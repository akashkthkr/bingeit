const pad = (n: number) => String(n).padStart(2, '0');

/** 0:00, 4:05 or 1:02:03. */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 4.2 MB/s, 820 KB/s or 0 KB/s. */
export function formatSpeed(bytesPerSecond: number): string {
  return bytesPerSecond >= 1048576 ? `${(bytesPerSecond / 1048576).toFixed(1)} MB/s` : `${Math.round(bytesPerSecond / 1024)} KB/s`;
}
