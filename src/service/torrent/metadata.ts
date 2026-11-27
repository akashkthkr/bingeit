// What the engine needs to know about a torrent, from a .torrent file, a
// magnet link (info hash and trackers only), or the info dictionary peers
// send for a magnet link (ut_metadata).
import parseTorrent, { type ParsedTorrent } from 'parse-torrent';

export interface TorrentFileEntry {
  name: string;
  path: string;
  length: number;
  /** Byte offset of the file within the torrent's concatenated data. */
  offset: number;
}

export interface TorrentInfo {
  infoHash: string;
  name: string;
  announce: string[];
  pieceLength: number;
  pieceCount: number;
  lastPieceLength: number;
  /** SHA-1 of every piece, 20 bytes each. */
  pieceHashes: Buffer[];
  files: TorrentFileEntry[];
  length: number;
  /** The bencoded info dictionary, kept so a resumed title needs no peer to send it again. */
  infoDictionary: Buffer;
}

export interface MagnetInfo {
  infoHash: string;
  name: string | undefined;
  announce: string[];
}

function complete(parsed: ParsedTorrent): TorrentInfo {
  const pieces = parsed.pieces as string[];
  return {
    infoHash: parsed.infoHash,
    name: parsed.name as string,
    announce: parsed.announce,
    pieceLength: parsed.pieceLength as number,
    pieceCount: pieces.length,
    lastPieceLength: parsed.lastPieceLength as number,
    pieceHashes: pieces.map((hex) => Buffer.from(hex, 'hex')),
    files: (parsed.files as TorrentFileEntry[]).map(({ name, path, length, offset }) => ({ name, path, length, offset })),
    length: parsed.length as number,
    infoDictionary: parsed.infoBuffer as Buffer,
  };
}

export function fromTorrentFile(torrent: Buffer): TorrentInfo {
  return complete(parseTorrent(torrent));
}

/** The info dictionary is a bencoded dict, so wrapping it as { info: ... } gives a valid .torrent. */
export function fromInfoDictionary(info: Buffer, announce: string[]): TorrentInfo {
  const torrent = Buffer.concat([Buffer.from('d4:info'), info, Buffer.from('e')]);
  return { ...complete(parseTorrent(torrent)), announce };
}

export function fromMagnet(link: string): MagnetInfo {
  if (!link.startsWith('magnet:')) throw new Error('not a magnet link');
  const parsed = parseTorrent(link);
  return { infoHash: parsed.infoHash, name: parsed.name, announce: parsed.announce };
}

const VIDEO = /\.(mkv|mp4|m4v|avi|mov|webm|ts|m2ts)$/i;

/** The file to play: the largest video (samples and extras are smaller). */
export function pickVideoFile(files: readonly TorrentFileEntry[]): TorrentFileEntry | undefined {
  return files.filter((f) => VIDEO.test(f.name)).sort((a, b) => b.length - a.length)[0];
}
