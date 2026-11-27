import { Show } from 'solid-js';
import { formatSpeed } from '../player/format';

export interface LoadingInfo {
  /** "Connecting to peers…", "Buffering", "Starting playback…" */
  label: string;
  /** 0-100 when known. */
  percent?: number;
  peers?: number;
  discovered?: number;
  downloadBps?: number;
  /** A line of context, e.g. "Best so far: 1080p · 1.2 GB". */
  note?: string;
}

/** What shows while a title gets ready: its artwork, how far along it is, and the swarm live. */
export function LoadingPanel(props: { title: string; subtitle?: string | undefined; backdrop?: string | undefined; info: LoadingInfo; overlay?: boolean }) {
  return (
    <div class={props.overlay ? 'loading-panel overlay' : 'loading-panel'} style={{ 'background-image': props.backdrop ? `url("${props.backdrop}")` : undefined }}>
      <div class="loading-shade" />
      <div class="loading-body">
        <Show when={!props.overlay}>
          <h1>{props.title}</h1>
          <Show when={props.subtitle}>{(s) => <p class="loading-subtitle">{s()}</p>}</Show>
        </Show>
        <div class="loading-status" role="status">
          <span class="spinner" aria-hidden="true" />
          <span data-testid="loading-label">
            {props.info.label}
            {props.info.percent === undefined ? '' : ` ${props.info.percent}%`}
          </span>
        </div>
        <Show when={props.info.note}>
          {(note) => (
            <p class="loading-note" data-testid="loading-note">
              {note()}
            </p>
          )}
        </Show>
        <div class="loading-bar">
          <div class={props.info.percent === undefined ? 'loading-fill indeterminate' : 'loading-fill'} style={{ width: `${props.info.percent ?? 30}%` }} />
        </div>
        <p class="loading-stats" data-testid="loading-stats">
          {[
            props.info.peers === undefined ? undefined : `${props.info.peers} ${props.info.peers === 1 ? 'peer' : 'peers'} connected`,
            props.info.downloadBps === undefined ? undefined : formatSpeed(props.info.downloadBps),
            props.info.discovered ? `${props.info.discovered} found` : undefined,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </div>
  );
}
