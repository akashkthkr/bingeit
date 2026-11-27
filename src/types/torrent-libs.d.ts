// Minimal types for the untyped BitTorrent libraries, covering only what BingeIt uses.

declare module 'parse-torrent' {
  function parseTorrent(input: string | Buffer): parseTorrent.ParsedTorrent;
  namespace parseTorrent {
    interface TorrentFile {
      path: string;
      name: string;
      length: number;
      offset: number;
    }
    interface ParsedTorrent {
      infoHash: string;
      /** Always present, possibly empty. */
      announce: string[];
      name?: string;
      files?: TorrentFile[];
      length?: number;
      pieceLength?: number;
      lastPieceLength?: number;
      pieces?: string[];
      infoBuffer?: Buffer;
    }
  }
  export = parseTorrent;
}

declare module 'create-torrent' {
  function createTorrent(
    input: Buffer | Buffer[] | string,
    options: Record<string, unknown>,
    callback: (error: Error | null, torrent: Buffer) => void,
  ): void;
  export = createTorrent;
}

declare module 'bittorrent-protocol' {
  import { Duplex } from 'stream';
  class Wire extends Duplex {
    peerChoking: boolean;
    peerPieces: { get(index: number): boolean };
    peerId: string;
    requests: unknown[];
    ut_metadata: {
      fetch(): void;
      setMetadata(metadata: Buffer): void;
      on(event: 'metadata', listener: (metadata: Buffer) => void): void;
      on(event: 'warning', listener: (error: Error) => void): void;
    };
    ut_pex: {
      on(event: 'peer', listener: (address: string) => void): void;
      addPeer(address: string): void;
      _sendMessage(): void;
    };
    use(extension: unknown): void;
    handshake(infoHash: string, peerId: string, extensions?: Record<string, boolean>): void;
    bitfield(bitfield: unknown): void;
    have(index: number): void;
    interested(): void;
    unchoke(): void;
    request(index: number, offset: number, length: number, callback: (error: Error | null, block: Buffer) => void): void;
    cancel(index: number, offset: number, length: number): void;
    setTimeout(ms: number, unref?: boolean): void;
    setKeepAlive(enable: boolean): void;
    destroy(): this;
  }
  export = Wire;
}

declare module 'ut_metadata' {
  function utMetadata(metadata?: Buffer): unknown;
  export = utMetadata;
}

declare module 'bitfield' {
  export default class BitField {
    constructor(length: number);
    get(index: number): boolean;
    set(index: number, value?: boolean): void;
  }
}

declare module 'torrent-discovery' {
  import { EventEmitter } from 'events';
  class Discovery extends EventEmitter {
    constructor(options: Record<string, unknown>);
    destroy(callback?: () => void): void;
  }
  export = Discovery;
}

declare module 'ut_pex' {
  function utPex(): unknown;
  export = utPex;
}
