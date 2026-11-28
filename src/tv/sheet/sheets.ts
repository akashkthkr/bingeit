// The sheets of choices the worker's screens have open. A screen asks for one and waits for its answer.
// The sheet stays with its screen: drawn over it while it is on top, kept while another screen covers it,
// gone with it.
import { createSignal } from 'solid-js';
import type { SheetAnswer, SheetAsk } from '../../shared/host-protocol';

export interface AskedSheet {
  /** The screen that asked: a tab's name, a stacked screen's key. */
  owner: string;
  sheet: SheetAsk;
  /** Closes it: with the choice picked, or without one. */
  answer(answer?: SheetAnswer): void;
}

export function createSheets() {
  const [open, setOpen] = createSignal<AskedSheet[]>([]);
  const of = (owner: string): AskedSheet | undefined => open().find((asked) => asked.owner === owner);
  /** The screen's sheet, if it has one open, closes without a choice. */
  const close = (owner: string): void => of(owner)?.answer();
  return {
    /** Every sheet open now, oldest first. */
    open,
    /** The sheet this screen has open. */
    of,
    /** Offers choices over this screen; resolves with the one picked, or nothing when it was closed. */
    ask(owner: string, sheet: SheetAsk): Promise<SheetAnswer | undefined> {
      close(owner); // one sheet a screen
      return new Promise((resolve) => {
        const asked: AskedSheet = {
          owner,
          sheet,
          answer(answer) {
            setOpen(open().filter((other) => other !== asked));
            resolve(answer);
          },
        };
        setOpen([...open(), asked]);
      });
    },
    close,
  };
}

export type Sheets = ReturnType<typeof createSheets>;
