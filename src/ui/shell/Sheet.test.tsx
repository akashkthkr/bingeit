import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sheet, type SheetOption } from './Sheet';

const UP = 38, DOWN = 40, LEFT = 37, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const focused = () => document.querySelector('.opt.focused')?.textContent;
afterEach(cleanup);

const options: Array<SheetOption<string | null>> = [
  { value: null, label: 'All genres' },
  ...Array.from({ length: 12 }, (_, n) => ({ value: `G${n}`, label: `Genre ${n}`, right: <i>R{n}</i> })),
  { value: 'DV', label: 'Dolby Vision', sub: 'This TV cannot play it', off: true },
];

describe('Sheet', () => {
  it('opens on the current value, ticked, and moves with Up and Down, scrolling long lists', () => {
    const onPick = vi.fn();
    render(() => <Sheet title="Genre" sub="Pick one." options={options} current="G2" onPick={onPick} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Genre' })).toBeTruthy();
    expect(focused()).toBe('✓Genre 2R2');
    expect(document.querySelector('.scrim')).toBeTruthy();
    for (let n = 0; n < 9; n++) press(DOWN);
    expect(focused()).toBe('Genre 11R11');
    expect((document.querySelector('.list-inner') as HTMLElement).style.transform).toBe('translateY(calc(-272 * var(--u)))'); // the 13th option: four options (68 units each) below the first nine
    press(UP);
    press(OK);
    expect(onPick).toHaveBeenCalledWith('G10');
  });

  it('lists options that cannot be picked, saying why, and stops at both ends', () => {
    const onBlocked = vi.fn();
    const onPick = vi.fn();
    render(() => <Sheet title="Versions" sub="" options={options} current={null} onPick={onPick} onBlocked={onBlocked} onClose={() => {}} overVideo width={820} />);
    expect(document.querySelector('.scrim')).toBeNull();
    expect((document.querySelector('.sheet') as HTMLElement).style.width).toBe('calc(820 * var(--u))');
    press(UP);
    for (let n = 0; n < 20; n++) press(DOWN);
    expect(document.querySelector('.opt.focused small')?.textContent).toBe('This TV cannot play it');
    press(OK);
    expect(onBlocked).toHaveBeenCalledWith(options[13]);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('closes with Back, and opens on the first option when the current one is not listed', () => {
    const onClose = vi.fn();
    render(() => <Sheet title="T" sub="" options={options.slice(0, 2)} current="nope" onPick={() => {}} onClose={onClose} />);
    expect(focused()).toBe('All genres');
    press(LEFT); // no use for it
    press(OK); // no onBlocked needed for a pickable option
    press(BACK);
    expect(onClose).toHaveBeenCalled();
  });

  it('ignores OK on an unpickable option when nobody asks why', () => {
    render(() => <Sheet title="T" sub="" options={[options[13] as SheetOption<string | null>]} current={null} onPick={() => {}} onClose={() => {}} />);
    press(OK);
    expect(focused()).toBe('Dolby VisionThis TV cannot play it');
  });
});
