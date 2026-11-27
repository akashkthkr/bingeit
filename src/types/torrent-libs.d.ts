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
