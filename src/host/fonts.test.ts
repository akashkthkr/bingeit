import { describe, expect, it } from 'vitest';
import { fontUrls, type Xhr } from './fonts';

describe('fontUrls', () => {
  it('reads each font file and hands back a blob URL, or the file\'s own URL when it cannot read it', async () => {
    const requests: Array<Xhr & { url: string }> = [];
    const xhr = (): Xhr => {
      const r = {
        url: '',
        responseType: '' as XMLHttpRequestResponseType,
        response: null as unknown,
        onload: null as (() => void) | null,
        onerror: null as (() => void) | null,
        open(_method: string, url: string) {
          r.url = url;
        },
        send() {
          requests.push(r);
          if (r.url.includes('broken')) r.onerror?.();
          else {
            r.response = new Blob([r.url]);
            r.onload?.();
          }
        },
      };
      return r;
    };
    let n = 0;
    const urls = await fontUrls({ Manrope: 'fonts/Manrope.woff2', Fraunces: 'fonts/broken.woff2' }, xhr, () => `blob:${++n}`);
    expect(urls).toEqual({ Manrope: 'blob:1', Fraunces: 'fonts/broken.woff2' });
    expect(requests.map((r) => r.responseType)).toEqual(['blob', 'blob']);
  });
});
