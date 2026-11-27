// Free, ad-free, non-torrent sources, tried before torrents: today the
// Internet Archive's feature films (public domain and freely licensed). Files
// play straight over HTTPS, no engine involved. Only HD (720p and up) counts.
import type { FetchJson, TitleCard } from './catalog';

export interface FreeStream {
  url: string;
  height: number;
  sizeBytes: number;
  source: string;
  license: string;
}

const ARCHIVE = 'https://archive.org';
const MIN_HEIGHT = 720;

interface ArchiveFile {
  name: string;
  format?: string;
  height?: string;
  size?: string;
}

const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function findFreeStreams(title: Pick<TitleCard, 'name' | 'year'>, fetchJson: FetchJson): Promise<FreeStream[]> {
  const year = Number.parseInt(title.year ?? '', 10);
  if (!(year > 0)) return [];
  try {
    const q = `title:("${title.name.replace(/"/g, '')}") AND collection:(feature_films) AND year:[${year - 1} TO ${year + 1}]`;
    const url = `${ARCHIVE}/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=year&sort[]=downloads+desc&rows=5&output=json`;
    const { response } = (await fetchJson(url)) as { response: { docs: Array<{ identifier: string; title: string }> } };
    const item = response.docs.find((d) => normal(d.title) === normal(title.name));
    if (!item) return [];
    const meta = (await fetchJson(`${ARCHIVE}/metadata/${item.identifier}`)) as { metadata: { licenseurl?: string }; files: ArchiveFile[] };
    const license = /publicdomain/i.test(meta.metadata.licenseurl ?? '') ? 'Public domain' : 'Free to watch';
    return meta.files
      .filter((f) => /\.(mp4|mkv)$/i.test(f.name) && /h\.264|mpeg4/i.test(f.format ?? '') && Number(f.height) >= MIN_HEIGHT)
      .map((f) => ({ url: `${ARCHIVE}/download/${item.identifier}/${f.name}`, height: Number(f.height), sizeBytes: Number(f.size), source: 'Internet Archive', license }))
      .sort((a, b) => b.height - a.height || a.sizeBytes - b.sizeBytes);
  } catch {
    return []; // the archive is down or slow: torrents still work
  }
}
