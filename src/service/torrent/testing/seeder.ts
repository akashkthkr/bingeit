// Test helper (excluded from coverage): a minimal BitTorrent seeder on
// loopback, so the session is tested against the real wire protocol.
import { createHash } from 'crypto';
import createTorrent from 'create-torrent';
import net from 'net';
import Protocol from 'bittorrent-protocol';
import utMetadata from 'ut_metadata';
import utPex from 'ut_pex';
import BitField from 'bitfield';
import { fromTorrentFile, type TorrentInfo } from '../metadata';


export interface FakeFile {
  name: string;
  data: Buffer;
}

export async function makeTorrent(files: FakeFile[], pieceLength: number): Promise<{ info: TorrentInfo; torrent: Buffer; data: Buffer }> {
  const inputs = files.map((f) => Object.assign(Buffer.from(f.data), { name: f.name }));
  const torrent = await new Promise<Buffer>((resolve, reject) =>
    createTorrent(inputs.length === 1 ? inputs[0]! : inputs, { name: files.length === 1 ? files[0]!.name : 'Test', pieceLength, announceList: [] }, (e, t) => (e ? reject(e) : resolve(t))),
  );
  return { info: fromTorrentFile(torrent), torrent, data: Buffer.concat(files.map((f) => f.data)) };
}

export function randomData(size: number, seed: number): Buffer {
  const out = Buffer.alloc(size);
  let block = createHash('sha256').update(String(seed)).digest();
  for (let i = 0; i < size; i += 32) {
    block.copy(out, i, 0, Math.min(32, size - i));
    block = createHash('sha256').update(block).digest();
  }
  return out;
}

export interface SeederOptions {
  /** Pieces sent with a wrong byte the first time they are requested. */
  corruptOnce?: number[];
  /** Pieces this seeder does not have. */
  missing?: number[];
  /** Destroy each connection after serving this many blocks. */
  dieAfterBlocks?: number;
  /** Stop answering requests (without disconnecting) after this many blocks. */
  stallAfterBlocks?: number;
  /** Delay each block by this many ms. */
  delayMs?: number;
  /** Pieces announced with HAVE only after the peer says it is interested. */
  lateHave?: number[];
  /** Peers to tell the client about by peer exchange (PEX). */
  pexPeers?: string[];
  /** Answer with a different info hash. */
  wrongInfoHash?: boolean;
}

export class Seeder {
  readonly served: number[] = [];
  private server: net.Server | undefined;
  private readonly sockets = new Set<net.Socket>();
  private readonly corrupted = new Set<number>();

  constructor(private readonly info: TorrentInfo, private readonly data: Buffer, private readonly options: SeederOptions = {}) {}

  async start(): Promise<string> {
    const server = net.createServer((socket) => this.serve(socket));
    this.server = server;
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `127.0.0.1:${(server.address() as net.AddressInfo).port}`;
  }

  private serve(socket: net.Socket): void {
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    socket.on('error', () => {});
    const wire = new Protocol();
    socket.pipe(wire).pipe(socket);
    wire.use(utMetadata(this.info.infoDictionary));
    wire.use(utPex());
    wire.on('extended', (ext: string) => {
      if (ext !== 'handshake' || !this.options.pexPeers) return;
      for (const peer of this.options.pexPeers) wire.ut_pex.addPeer(peer);
      setTimeout(() => wire.ut_pex._sendMessage(), 10);
    });
    let blocks = 0;
    wire.on('handshake', () => {
      const hash = this.options.wrongInfoHash ? 'f'.repeat(40) : this.info.infoHash;
      wire.handshake(hash, randomData(20, 99).toString('hex'), { dht: false });
      const have = new BitField(this.info.pieceCount);
      const absent = [...(this.options.missing ?? []), ...(this.options.lateHave ?? [])];
      for (let i = 0; i < this.info.pieceCount; i++) if (!absent.includes(i)) have.set(i, true);
      wire.bitfield(have);
    });
    wire.on('interested', () => {
      wire.unchoke();
      for (const piece of this.options.lateHave ?? []) setTimeout(() => wire.have(piece), 20);
    });
    wire.on('request', (index: number, offset: number, length: number, respond: (e: Error | null, b?: Buffer) => void) => {
      const start = index * this.info.pieceLength + offset;
      const block = Buffer.from(this.data.subarray(start, start + length));
      if (this.options.corruptOnce?.includes(index) && !this.corrupted.has(index) && offset === 0) {
        this.corrupted.add(index);
        block[0] = block[0]! ^ 0xff;
      }
      const send = () => {
        if (this.options.stallAfterBlocks !== undefined && blocks >= this.options.stallAfterBlocks) return;
        if (this.options.dieAfterBlocks !== undefined && ++blocks > this.options.dieAfterBlocks) {
          socket.destroy();
          return;
        }
        if (this.options.stallAfterBlocks !== undefined) blocks++;
        this.served.push(index);
        respond(null, block);
      };
      if (this.options.delayMs) setTimeout(send, this.options.delayMs);
      else send();
    });
    wire.on('error', () => {});
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
  }
}
