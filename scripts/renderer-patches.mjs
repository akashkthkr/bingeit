// Small changes to Lightning's renderer (@solidtv/renderer), made as the worker's script is built: each
// replaces one exact passage of the renderer's code, and the build fails should a passage not be found (a
// renderer update then needs the patch looked at again; src/tv/renderer-patches.test.ts checks them all).
// - A text atlas comes ready (src/tv/fonts/atlas-binary.ts): its data as an object with its kerning table
//   made, not JSON to fetch and parse, and its distance field as one byte a pixel, uploaded as a luminance
//   texture (the SDF shader reads the median of r, g and b: a luminance texel gives all three).
// - Home's atlases go to the GPU as soon as they are read (`atOnce`), not one or two a frame: Home waited
//   ~110 ms for three frames drawn into the hidden canvas for them (traced on the TV, 2026-11-28).
// - The renderer's two fixed buffers are filled without interpreted loops of 131k and 98k stores: on the TV
//   they took ~60 ms and a synchronous optimisation of the renderer's constructor while it was made.
// - A property set anew stops the animation still running on it. The renderer kept that one going when the
//   new value came with other settings, and the binding when it came with none (set at once): the old one
//   then wrote over the new value to its end. A widened tile closing fades its picture over 260 ms; opened
//   again within that (every step of a held key, two quick presses), its picture was set to show at once,
//   faded out by the fade still running, and stayed out: the tile stood on its poster (traced 2026-11-29).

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
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/CoreTextureManager\.js$/,
    edits: [
      [
        '            if (isImage === false) {\n                // `uploadTexture` records failure',
        '            if (isImage === false || textureDataResult.data?.atOnce === true) {\n                // `uploadTexture` records failure',
      ],
    ],
  },
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/renderers\/webgl\/WebGlRenderer\.js$/,
    edits: [
      [
        `        for (let i = 0; i < MAX_QUADS * 8; i += 8) {
            nodeCoords[i] = 0;
            nodeCoords[i + 1] = 0;
            nodeCoords[i + 2] = 1;
            nodeCoords[i + 3] = 0;
            nodeCoords[i + 4] = 0;
            nodeCoords[i + 5] = 1;
            nodeCoords[i + 6] = 1;
            nodeCoords[i + 7] = 1;
        }`,
        `        nodeCoords.set([0, 0, 1, 0, 0, 1, 1, 1]);
        for (let filled = 8; filled < MAX_QUADS * 8; filled *= 2) {
            nodeCoords.copyWithin(filled, 0, Math.min(filled, MAX_QUADS * 8 - filled));
        }`,
      ],
    ],
  },
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/renderers\/webgl\/internal\/RendererUtils\.js$/,
    edits: [
      [
        `    for (let i = 0, j = 0; i < MAX_QUADS * 6; i += 6, j += 4) {
        indices[i] = j;
        indices[i + 1] = j + 1;
        indices[i + 2] = j + 2;
        indices[i + 3] = j + 2;
        indices[i + 4] = j + 1;
        indices[i + 5] = j + 3;
    }`,
        `    // Two indices a store, on a little-endian machine (the TV's and every other this runs on).
    const words = new Uint32Array(indices.buffer);
    if (new Uint8Array(new Uint16Array([1]).buffer)[0] === 1) {
        for (let w = 0, j = 0; w < MAX_QUADS * 3; w += 3, j += 4) {
            words[w] = j | ((j + 1) << 16);
            words[w + 1] = (j + 2) | ((j + 2) << 16);
            words[w + 2] = (j + 1) | ((j + 3) << 16);
        }
    }
    else {
        for (let i = 0, j = 0; i < MAX_QUADS * 6; i += 6, j += 4) {
            indices[i] = j;
            indices[i + 1] = j + 1;
            indices[i + 2] = j + 2;
            indices[i + 3] = j + 2;
            indices[i + 4] = j + 1;
            indices[i + 5] = j + 3;
        }
    }`,
      ],
    ],
  },
  {
    file: /@solidtv\/renderer\/dist\/src\/core\/CoreNode\.js$/,
    edits: [
      [
        `        const animationProps = { [name]: value };
        const controller = createAnimation(this.stage.animationManager, this, animationProps, settings);`,
        `        if (animations[name]) {
            animations[name].controller.stop();
        }
        const animationProps = { [name]: value };
        const controller = createAnimation(this.stage.animationManager, this, animationProps, settings);`,
      ],
    ],
  },
  {
    file: /@solidtv\/solid\/dist\/src\/core\/elementNode\.js$/,
    edits: [
      [
        `        this.lng[name] =
            value;
    }
    _fireAnimationEvents(`,
        `        const running = this.lng._animations ? this.lng._animations[name] : undefined;
        if (running) {
            running.controller.stop();
        }
        this.lng[name] =
            value;
    }
    _fireAnimationEvents(`,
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
