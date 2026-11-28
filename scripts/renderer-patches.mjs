// Small changes to Lightning's renderer (@solidtv/renderer), made as the worker's script is built: each
// replaces one exact passage of the renderer's code, and the build fails should a passage not be found (a
// renderer update then needs the patch looked at again). They let a text atlas come ready (src/tv/fonts/
// atlas-binary.ts): its data as an object with its kerning table made, not JSON to fetch and parse, and its
// distance field as one byte a pixel, uploaded as a luminance texture (the SDF shader reads the median of
// r, g and b: a luminance texel gives all three).

const LUMINANCE = 0x1909;
const UNPACK_ALIGNMENT = 0x0cf5;

export const PATCHES = [
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/text-rendering\/SdfFontHandler\.js$/,
    edits: [
      ['const { fontFamily, atlasUrl, atlasDataUrl, metrics } = options;', 'const { fontFamily, atlasUrl, atlasDataUrl, metrics, atlasData, atlasPixels } = options;'],
      ['if (atlasDataUrl === undefined) {', 'if (atlasDataUrl === undefined && atlasData === undefined) {'],
      ['const fetchFontData = () => fetchResource(', 'const fetchFontData = () => atlasData !== undefined ? Promise.resolve(atlasData) : fetchResource('],
      ['src: atlasBlob !== null ? atlasBlob : atlasUrl,', 'src: atlasPixels !== undefined ? atlasPixels : atlasBlob !== null ? atlasBlob : atlasUrl,'],
      ['const kernings = buildKerningTable(fontData.kernings);', 'const kernings = fontData.kerningTable !== undefined ? fontData.kerningTable : buildKerningTable(fontData.kernings);'],
    ],
  },
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/renderers\/webgl\/WebGlCtxTexture\.js$/,
    edits: [
      [
        'else if (tdata && tdata instanceof Uint8Array) {',
        `else if (tdata && tdata.luminance instanceof Uint8Array) {
            w = tdata.width;
            h = tdata.height;
            glw.bindTexture(this._nativeCtxTexture);
            glw.pixelStorei(glw.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            glw.pixelStorei(${UNPACK_ALIGNMENT}, 1);
            glw.texImage2D(0, ${LUMINANCE}, w, h, 0, ${LUMINANCE}, glw.UNSIGNED_BYTE, tdata.luminance);
            glw.pixelStorei(${UNPACK_ALIGNMENT}, 4);
            if (this.checkGLError() === true) {
                throw this.textureSource.error || new Error('WebGL Error');
            }
            this.setTextureMemUse(w * h * memoryPadding);
        }
        else if (tdata && tdata instanceof Uint8Array) {`,
      ],
    ],
  },
];

/** `code` of the module `id`, with its patches made. */
export function patchRenderer(code, id) {
  const patch = PATCHES.find((p) => p.file.test(id));
  if (!patch) return code;
  return patch.edits.reduce((out, [from, to]) => {
    if (out.split(from).length !== 2) throw new Error(`renderer-patches: the passage "${from}" is not in ${id} exactly once (has the renderer changed?)`);
    return out.replace(from, to);
  }, code);
}

/** The Vite plugin. */
export function rendererPatches() {
  return {
    name: 'bingeit-renderer-patches',
    enforce: 'pre',
    transform(code, id) {
      const patched = patchRenderer(code, id);
      return patched === code ? null : { code: patched, map: null };
    },
  };
}
