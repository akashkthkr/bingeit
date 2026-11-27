import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrackPanel, type TrackPanelProps } from './TrackPanel';

const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
afterEach(cleanup);

function mount(over: Partial<TrackPanelProps> = {}) {
  const props: TrackPanelProps = {
    audio: [
      { index: 1, label: 'English · EAC3 · 6 ch', language: 'eng', selected: true },
      { index: 2, label: 'Polish · AC3 · 6 ch', language: 'pol', selected: false },
    ],
    subtitles: ['English · BluRay', 'English · Web', 'French'],
    subtitle: 0,
    offsetMs: 0,
    size: 'medium',
    onAudio: vi.fn(),
    onSubtitle: vi.fn(),
    onOffset: vi.fn(),
    onSize: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(() => <TrackPanel {...props} />);
  return props;
}
const focused = () => document.querySelector('.track-item.focused')?.textContent;

describe('TrackPanel', () => {
  it('opens on the subtitle playing, marks what is chosen, and picks with OK', () => {
    const p = mount();
    expect(focused()).toBe('English · BluRay');
    expect([...document.querySelectorAll('.track-item.chosen')].map((e) => e.textContent)).toEqual(['English · EAC3 · 6 ch', 'English · BluRay', 'Medium']);
    press(UP); // Off
    press(OK);
    expect(p.onSubtitle).toHaveBeenCalledWith('off');
    press(DOWN);
    press(DOWN);
    press(DOWN);
    press(OK);
    expect(p.onSubtitle).toHaveBeenLastCalledWith(2);
  });

  it('switches audio in the left column', () => {
    const p = mount();
    press(LEFT);
    expect(focused()).toBe('English · EAC3 · 6 ch');
    press(DOWN);
    press(OK);
    expect(p.onAudio).toHaveBeenCalledWith(2);
    press(LEFT); // already leftmost
    expect(focused()).toBe('Polish · AC3 · 6 ch');
  });

  it('shifts subtitle timing and changes their size in the right column', () => {
    const p = mount({ offsetMs: 1500 });
    press(RIGHT);
    expect(focused()).toBe('Earlier');
    expect(screen.getByTestId('offset').textContent).toBe('+1.5 s');
    press(OK);
    expect(p.onOffset).toHaveBeenCalledWith(-500);
    press(DOWN);
    press(OK);
    expect(p.onOffset).toHaveBeenLastCalledWith(500);
    press(DOWN); // Small
    press(DOWN); // Medium
    press(DOWN); // Large
    press(OK);
    expect(p.onSize).toHaveBeenCalledWith('large');
    press(UP);
    press(OK);
    expect(p.onSize).toHaveBeenLastCalledWith('medium');
    press(UP);
    press(OK);
    expect(p.onSize).toHaveBeenLastCalledWith('small');
    press(RIGHT); // already rightmost
    press(BACK);
    expect(p.onClose).toHaveBeenCalled();
  });

  it('starts on Off when subtitles are off, says when there is nothing to choose, and shows negative offsets', () => {
    mount({ audio: [], subtitles: [], subtitle: 'off', offsetMs: -500 });
    expect(focused()).toBe('Off');
    expect(screen.getByText('Only the default track')).toBeTruthy();
    expect(screen.getByText('None found')).toBeTruthy();
    expect(screen.getByTestId('offset').textContent).toBe('−0.5 s');
    press(LEFT); // an empty audio column is skipped
    expect(focused()).toBe('Off');
    press(DOWN); // nothing below Off
    press(40);
    expect(focused()).toBe('Off');
    press(65); // not a remote key
    press(415); // Play: not the panel's
    expect(focused()).toBe('Off');
  });
});
