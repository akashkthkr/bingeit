// Loads one of the app's TypeScript modules into a build script, bundled as the app has it.
import { build } from 'esbuild';

export async function tsModule(contents) {
  const out = await build({ stdin: { contents, resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}
