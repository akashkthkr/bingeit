// The worker that draws the screens, built as a file of its own: the page's HTML starts it before the
// app's script is read (bootstrap.ts). One line, so tests can stand in for it.
export { default as APP_WORKER_URL } from '../tv/main.tsx?worker&url';
