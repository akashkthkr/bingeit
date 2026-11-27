import { selectQuality } from '../../playback/select-quality';
import type { StreamOption } from './streams';

const FEATURE_LENGTH = 2 * 3600;

/** "148 min" in seconds; a feature length when unknown. */
export function runtimeSeconds(runtime: string | undefined): number {
  const minutes = Number.parseInt(runtime ?? '', 10);
  return minutes > 0 ? minutes * 60 : FEATURE_LENGTH;
}

const playable = (s: StreamOption) => s.audio !== 'dts' && s.audio !== 'truehd' && s.hdr !== 'dv' && s.english !== false;

/** The version to start: what the TV decodes, at the highest quality the connection sustains. */
export function chooseStream(
  streams: readonly StreamOption[],
  { runtimeSeconds: duration, bandwidthBps }: { runtimeSeconds: number; bandwidthBps: number },
): StreamOption | undefined {
  const decodable = streams.filter(playable);
  const pool = decodable.length > 0 ? decodable : streams;
  // An unknown size counts as fitting: it is usually a small file.
  const options = pool.map((s, index) => ({ label: String(index), height: s.height, sizeBytes: s.sizeBytes ?? 0, seeds: s.seeds }));
  const picked = selectQuality(options, { bandwidthBps, durationSeconds: duration });
  // Listed seed counts go stale: with none seeded, the best-ranked may still have peers.
  return picked === undefined ? pool[0] : pool[Number(picked.label)];
}

const HDR: Record<NonNullable<StreamOption['hdr']>, string> = { 'hdr10+': 'HDR10+', hdr10: 'HDR10', dv: 'Dolby Vision' };

function size(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

/** "2160p · HDR10 · 8.9 GB · 330 seeds", warning about audio this TV cannot decode. */
export function versionLabel(s: StreamOption): string {
  const parts = [s.quality === 'unknown' ? 'Unknown quality' : s.quality];
  if (s.hdr) parts.push(HDR[s.hdr]);
  if (s.audio === 'dts') parts.push('DTS (no sound on this TV)');
  if (s.audio === 'truehd') parts.push('TrueHD (no sound on this TV)');
  if (s.english === false) parts.push(s.languages ? `No English audio (${s.languages.join(', ')})` : 'No English audio');
  if (s.sizeBytes) parts.push(size(s.sizeBytes));
  parts.push(`${s.seeds} ${s.seeds === 1 ? 'seed' : 'seeds'}`);
  return parts.join(' · ');
}
