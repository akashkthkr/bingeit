export interface ByteRange {
  start: number;
  /** Inclusive. */
  end: number;
  /** True when answering a Range request (206), false for the whole file (200). */
  partial: boolean;
}

/** The byte range a player asks for (RFC 9110), or undefined if it cannot be served (416). */
export function parseRange(header: string | undefined, size: number): ByteRange | undefined {
  if (header === undefined) return { start: 0, end: size - 1, partial: false };
  const match = /^bytes=(\d*)-(\d*)/.exec(header);
  if (match === null) return undefined;
  const [, from = '', to = ''] = match;
  let start: number;
  let end: number;
  if (from === '') {
    const suffix = Number(to);
    if (suffix === 0) return undefined;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(from);
    end = to === '' ? size - 1 : Math.min(Number(to), size - 1);
  }
  return start < size && start <= end ? { start, end, partial: true } : undefined;
}
