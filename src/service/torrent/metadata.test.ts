import createTorrent from 'create-torrent';
import { describe, expect, it } from 'vitest';
import { fromInfoDictionary, fromMagnet, fromTorrentFile, pickVideoFile } from './metadata';

function makeTorrent(files: Array<{ name: string; size: number }>): Promise<Buffer> {
  const buffers = files.map((f) => Object.assign(Buffer.alloc(f.size, 7), { name: f.name }));
  return new Promise((resolve, reject) =>
    createTorrent(buffers, { name: 'Film', pieceLength: 16384, announceList: [['udp://tracker.example:1337']] }, (e, t) => (e ? reject(e) : resolve(t))),
  );
}

describe('torrent metadata', () => {
  it('reads a .torrent: pieces, sizes, files with their byte offsets', async () => {
    const info = fromTorrentFile(await makeTorrent([{ name: 'a.srt', size: 1000 }, { name: 'film.mp4', size: 40000 }]));
    expect(info.pieceLength).toBe(16384);
    expect(info.pieceCount).toBe(3);
    expect(info.lastPieceLength).toBe(41000 - 2 * 16384);
    expect(info.pieceHashes).toHaveLength(3);
    expect(info.pieceHashes[0]).toHaveLength(20);
    expect(info.files.map((f) => [f.name, f.offset, f.length])).toEqual([
      ['a.srt', 0, 1000],
      ['film.mp4', 1000, 40000],
    ]);
    expect(info.announce).toEqual(['udp://tracker.example:1337']);
    expect(info.infoHash).toMatch(/^[0-9a-f]{40}$/);
  });

  it('rebuilds the same info from the info dictionary a peer sends for a magnet link', async () => {
    const file = fromTorrentFile(await makeTorrent([{ name: 'film.mp4', size: 20000 }]));
    const rebuilt = fromInfoDictionary(file.infoDictionary, ['udp://other:1']);
    expect(rebuilt.infoHash).toBe(file.infoHash);
    expect(rebuilt.announce).toEqual(['udp://other:1']);
    expect(rebuilt.files[0]!.path).toBe(file.files[0]!.path);
  });

  it('reads the info hash and trackers from a magnet link', () => {
    const magnet = fromMagnet('magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel&tr=udp%3A%2F%2Fexplodie.org%3A6969');
    expect(magnet).toEqual({ infoHash: '08ada5a7a6183aae1e09d831df6748d566095a10', name: 'Sintel', announce: ['udp://explodie.org:6969'] });
    expect(fromMagnet('magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10').name).toBeUndefined();
  });

  it('rejects input that is not a torrent', () => {
    expect(() => fromMagnet('https://example.com')).toThrow('not a magnet link');
    expect(() => fromTorrentFile(Buffer.from('nonsense'))).toThrow();
  });

  it('picks the largest video file to play', async () => {
    const info = fromTorrentFile(
      await makeTorrent([{ name: 'sample.mkv', size: 3000 }, { name: 'film.mkv', size: 30000 }, { name: 'poster.jpg', size: 90000 }]),
    );
    expect(pickVideoFile(info.files)?.name).toBe('film.mkv');
    expect(pickVideoFile(info.files.filter((f) => f.name.endsWith('.jpg')))).toBeUndefined();
  });
});
