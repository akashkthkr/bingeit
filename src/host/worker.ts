// The worker that draws the screens, inlined by the bundler (a blob worker: a page from file:// may not
// start one from a file). One line, so tests can stand in for it.
export { default as AppWorker } from '../tv/main.tsx?worker&inline';
