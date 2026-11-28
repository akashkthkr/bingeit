import { For, Show, createMemo, useContext, type JSX } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import { Img, KIND_NAME, MetaLine } from '../browse/meta';
import { Tile } from '../browse/Tile';
import { LAYOUT, SIZE, u } from '../design/tokens';
import { progressOf } from '../history/progress';
import { useKeys } from '../remote/use-keys';
import { Trailers } from '../trailer/availability';
import { Sheet } from '../shell/Sheet';
import { seasonName, watched, type VersionChoice, type VersionOption } from './model';
import { faceColour, initials } from './PersonPage';
import { VERSIONS_SUB, createTitleState, versionsTitle, type TitleStateProps } from './title-state';

export { BACKDROP_TRAILER_REST_MS } from './title-state';

export interface TitlePageProps extends TitleStateProps {
  /** The trailer, muted, behind the info after a rest. */
  preview?: ((card: TitleCard, active?: () => boolean) => JSX.Element) | undefined;
}

/** What a version shows on the right of its line: its size and sharing, and dots for how well it is shared. */
export function versionRight(o: Pick<VersionOption, 'detail' | 'dots'>): JSX.Element {
  if (!o.detail) return undefined;
  return (
    <>
      {o.detail}
      <Show when={o.dots}>
        <br />
      </Show>
      <Show when={o.dots}>
        {(dots) => (
          <span class="dots">
            <For each={[1, 2, 3, 4]}>{(n) => <i classList={{ on: n <= dots() }} />}</For>
          </span>
        )}
      </Show>
    </>
  );
}

/** A title's page: backdrop and info, then seasons and episodes, cast and crew, and more like it. */
export function TitlePage(props: TitlePageProps) {
  const trailers = useContext(Trailers);
  const state = createTitleState(props, trailers);
  const { title, sections, section, s, actions, seasons, season, seasonAt, episodes, epAt, current, crew, castAt, more, moreAt, tops, offset, sheet } = state;
  useKeys(state.key, () => !sheet());

  return (
    <div class="page" classList={{ scrolled: s() > 0 }}>
      <div class="backdrop">
        <Img src={title().background} />
        <Show when={state.backdropTrailer() && props.preview}>{props.preview?.(title())}</Show>
      </div>
      <div class="compact">
        <Show when={title().logo} fallback={<b class="compact-name">{title().name}</b>}>
          <Img src={title().logo} alt={title().name} />
        </Show>
        <span>
          {title().year}
          {state.seasonsLine() ? ` · ${state.seasonsLine()}` : ''}
        </span>
      </div>
      <div class="info">
        <div class="kind">{KIND_NAME[props.card.kind]}</div>
        <Show when={title().logo} fallback={<div class="title-text">{title().name}</div>}>
          <Img class="logo" src={title().logo} alt={title().name} />
        </Show>
        <MetaLine card={title()} badges={state.badges()} extra={state.seasonsLine() ? <span>{state.seasonsLine()}</span> : undefined} />
        <p class="desc long">{title().description}</p>
        <div class="people">
          <Show when={title().director?.length}>
            <div>
              <b>Director</b> {(title().director as string[]).slice(0, 2).join(', ')}
            </div>
          </Show>
          <Show when={title().cast.length}>
            <div>
              <b>Starring</b> {title().cast.slice(0, 3).join(', ')}
            </div>
          </Show>
        </div>
        <div class="actions">
          <For each={actions()}>
            {(b, i) => (
              <span class="btn" classList={{ primary: !!b.primary, focused: s() === 0 && state.focusedAction() === i() }}>
                <Show when={b.icon}>{playIcon()}</Show>
                {b.label}
                <Show when={b.small}>
                  {' '}
                  <small>{b.small}</small>
                </Show>
              </span>
            )}
          </For>
        </div>
      </div>
      <div class="sections" style={s() === 0 ? { top: u(SIZE.titleSectionsPeek) } : undefined}>
        <div class="column" style={{ transform: `translateY(${u(-offset())})` }}>
          <Show when={sections().includes('seasons')}>
            <div class="row" style={{ top: u(tops().seasons as number) }} classList={{ above: sections().indexOf('seasons') < s() - 1 }}>
              <div class="seasons">
                <For each={seasons()}>
                  {(n, i) => <span class="chip" classList={{ set: n === season(), focused: section() === 'seasons' && seasonAt() === i() }}>{seasonName(n)}</span>}
                </For>
              </div>
            </div>
            <div class="row" style={{ top: u(tops().episodes as number) }} classList={{ above: sections().indexOf('episodes') < s() }}>
              <h3 class="sec-title">
                Episodes <small>· {seasonName(season())} · {episodes().length} episodes</small>
              </h3>
              <div class="eps" style={{ transform: `translateX(${u(-Math.max(0, epAt() - 1) * LAYOUT.episodeStep)})` }}>
                <For each={episodes()}>
                  {(e, i) => {
                    const now = () => {
                      const c = current();
                      return !!c && c.season === e.season && c.episode === e.episode;
                    };
                    return (
                      <div class="ep" classList={{ focused: section() === 'episodes' && epAt() === i() }} data-testid="episode">
                        <div class="still">
                          <Img src={e.thumbnail ?? title().background} />
                          <span class="num">{e.episode}</span>
                          <Show when={watched(e, current())}>
                            <span class="watched">✓ WATCHED</span>
                          </Show>
                          <Show when={now() && props.watching}>
                            {(w) => (
                              <span class="bar">
                                <i style={{ width: `${Math.round(progressOf(w()).fraction * 100)}%` }} />
                              </span>
                            )}
                          </Show>
                        </div>
                        <h4>{e.name}</h4>
                        <p>{e.overview ?? ''}</p>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>
          <Show when={sections().includes('cast')}>
            <div class="row" style={{ top: u(tops().cast as number) }} classList={{ above: sections().indexOf('cast') < s() }}>
              <h3 class="sec-title">Cast &amp; crew</h3>
              <div class="people-row" style={{ transform: `translateX(${u(-Math.max(0, castAt() - SIZE.personsBeforeScroll) * LAYOUT.personStep)})` }}>
                <For each={crew()}>
                  {(p, i) => (
                    <div class="person" classList={{ focused: section() === 'cast' && castAt() === i() }} data-testid="person">
                      <div class="face" style={{ background: faceColour(p.name) }}>
                        {initials(p.name)}
                      </div>
                      <b>{p.name}</b>
                      <small>{p.role}</small>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>
          <section class="row" style={{ top: u(tops().more as number) }} data-testid="more">
            <h3 class="row-title">More like this</h3>
            <div class="track">
              <div class="strip" style={{ transform: `translateX(${u(-moreAt() * LAYOUT.tileStep)})` }}>
                <Show when={more()} fallback={<For each={[0, 1, 2, 3, 4, 5]}>{() => <div class="skeleton" />}</For>}>
                  {(list) => (
                    <For each={list()}>
                      {(card, i) => {
                        const on = () => section() === 'more' && moreAt() === i();
                        const preview = createMemo(() => (state.morePreview() === card && props.preview ? props.preview(card) : undefined));
                        // Each at its place in the row; those after the widened one stand aside.
                        const x = () => i() * LAYOUT.tileStep + (section() === 'more' && i() > moreAt() ? LAYOUT.wideExtra : 0);
                        return <Tile card={card} x={x()} focused={on()} expanded={on()} kindChip preview={preview()} />;
                      }}
                    </For>
                  )}
                </Show>
              </div>
            </div>
          </section>
        </div>
      </div>
      <Show when={sheet()}>
        {(open) => (
          <Sheet
            title={versionsTitle(open())}
            sub={VERSIONS_SUB}
            width={SIZE.versionsSheetWidth}
            options={open().options.map((o) => ({ value: o.value, label: o.label, sub: o.off ?? o.sub, off: !!o.off, right: versionRight(o) }))}
            current={open().options[0]?.value as VersionChoice}
            onPick={state.pick}
            onBlocked={(o) => props.toast(o.sub as string)} // a blocked version's line says why
            onClose={state.closeSheet}
          />
        )}
      </Show>
    </div>
  );
}

function playIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
