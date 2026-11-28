// How a screen asks for an image at the size it shows it (docs/loading.md): a hint in the URL's
// fragment, which no server sees. The texture loader (sized-texture.ts) decodes to it.
//   size=WxH          decode at exactly this size
//   fit=WxH           decode at most this size, keeping the image's shape (never larger)
//   crop=x,y,w,h      only this part, as fractions of the image (before sizing)
//   blur=s            blurred as CSS's blur(s px) would, s in the decoded image's own pixels (after sizing)

export interface Hint {
  size?: [number, number];
  fit?: [number, number];
  crop?: [number, number, number, number];
  blur?: number;
}

export function withHint(url: string, hint: Hint): string {
  const parts: string[] = [];
  if (hint.crop) parts.push(`crop=${hint.crop.join(',')}`);
  if (hint.size) parts.push(`size=${hint.size.join('x')}`);
  if (hint.fit) parts.push(`fit=${hint.fit.join('x')}`);
  if (hint.blur) parts.push(`blur=${hint.blur}`);
  return parts.length ? `${url}#${parts.join('&')}` : url;
}

const pair = (v: string) => v.split('x').map(Number) as [number, number];

export function readHint(src: string): { url: string; hint: Hint } {
  const at = src.indexOf('#');
  if (at < 0) return { url: src, hint: {} };
  const hint: Hint = {};
  for (const part of src.slice(at + 1).split('&')) {
    const [key, value = ''] = part.split('=');
    if (key === 'size') hint.size = pair(value);
    else if (key === 'fit') hint.fit = pair(value);
    else if (key === 'crop') hint.crop = value.split(',').map(Number) as [number, number, number, number];
    else if (key === 'blur') hint.blur = Number(value);
  }
  return { url: src.slice(0, at), hint };
}
