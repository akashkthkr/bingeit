import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKeys } from '../remote/use-keys';
import { Clock } from './Clock';
import { Logo } from './Logo';
import { Nav } from './Nav';
import { Shell } from './Shell';
import { Splash } from './Splash';
import { Toast, createToasts } from './Toast';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const focusedTab = () => document.querySelector('.tab.focused')?.getAttribute('aria-label');
const activeTab = () => document.querySelector('.tab.active')?.getAttribute('aria-label');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Shell', () => {
  const heard: string[] = [];
  beforeEach(() => heard.splice(0));
  function Content(props: { id: string; onUp(): void }) {
    useKeys((action) => {
      if (action === 'up' || action === 'back') return props.onUp();
      heard.push(`${props.id}:${action}`);
    });
    return <p>{props.id} content</p>;
  }
  const mount = () => render(() => <Shell content={(id, onUp) => <Content id={id} onUp={onUp} />} now={() => new Date(2026, 10, 27, 14, 5)} />);

  it('starts on Home with focus in its content, which hears the remote', () => {
    mount();
    expect(activeTab()).toBe('Home');
    expect(focusedTab()).toBeUndefined();
    press(RIGHT);
    expect(heard).toEqual(['home:right']);
  });

  it('moves up to the tabs, switches tab while moving along them, and goes down into the new tab', () => {
    mount();
    press(UP);
    expect(focusedTab()).toBe('Home');
    press(RIGHT);
    expect(activeTab()).toBe('Movies');
    expect(screen.getByText('movies content')).toBeTruthy();
    press(RIGHT); press(RIGHT); press(RIGHT); press(RIGHT); // stops at My List
    expect(activeTab()).toBe('My List');
    press(LEFT);
    press(DOWN);
    expect(focusedTab()).toBeUndefined();
    press(OK);
    expect(heard).toEqual(['anime:select']);
    expect(document.querySelector('[data-tab="home"]')?.classList.contains('hidden')).toBe(true); // kept, hidden
  });

  it('goes Home with Back from another tab, and OK in the tabs enters the content', () => {
    mount();
    press(BACK); // the content gives focus to the tabs
    for (let i = 0; i < 3; i++) press(LEFT); // stops at Search
    expect(activeTab()).toBe('Search');
    press(BACK);
    expect(activeTab()).toBe('Home');
    press(BACK); // already Home: stays
    expect(activeTab()).toBe('Home');
    press(OK);
    press(LEFT);
    expect(heard).toEqual(['home:left']);
  });
});

describe('Nav and clock', () => {
  it('shows the logo, every tab and the time, updating every few seconds', () => {
    vi.useFakeTimers();
    let t = new Date(2026, 10, 27, 14, 5);
    render(() => <Nav active="tv" focused="tv" now={() => t} />);
    expect(screen.getAllByRole('tab').map((e) => e.getAttribute('aria-label'))).toEqual(['Search', 'Home', 'Movies', 'TV', 'Anime', 'My List']);
    expect(screen.getByRole('img', { name: 'BingeIt' })).toBeTruthy();
    expect(document.querySelector('.clock')?.textContent).toMatch(/05/);
    t = new Date(2026, 10, 27, 14, 6);
    vi.advanceTimersByTime(15_000);
    expect(document.querySelector('.clock')?.textContent).toMatch(/06/);
  });

  it('reads the real time when not given one', () => {
    render(() => <Clock />);
    expect(document.querySelector('.clock')?.textContent).toMatch(/\d/);
  });
});

describe('Logo, launch screen and toasts', () => {
  it('draws the reel and the bar, each logo with its own mask', () => {
    render(() => (
      <>
        <Logo size="big" />
        <Logo size="navsize" />
      </>
    ));
    const masks = [...document.querySelectorAll('mask')].map((m) => m.id);
    expect(new Set(masks).size).toBe(2);
    expect(document.querySelectorAll('.lbar')).toHaveLength(2);
  });

  it('shows the tagline and fades out when leaving', () => {
    render(() => <Splash leaving={true} />);
    expect(screen.getByText('Keep watching')).toBeTruthy();
    expect(screen.getByTestId('splash').classList.contains('gone')).toBe(true);
  });

  it('shows one toast at a time and hides it after a few seconds', () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    render(() => <Toast toasts={toasts} />);
    toasts.show('Added');
    toasts.show('Liked');
    expect(screen.getByRole('status').textContent).toBe('Liked');
    vi.advanceTimersByTime(1000);
    expect(screen.queryByRole('status')).toBeNull();
    expect(createToasts().text()).toBeUndefined();
  });
});
