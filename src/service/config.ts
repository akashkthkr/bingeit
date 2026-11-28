// Engine settings for the TV (docs/tv-runtime.md explains the numbers).
import { APP, PACKAGE_ID } from '../shared/protocol';

const MiB = 1048576;

export const CONFIG = {
  /** The app's own flash folder; Tizen deletes it on uninstall. /tmp is RAM on the TV. */
  dataDir: `/opt/usr/home/owner/apps_rw/${PACKAGE_ID}/data`,
  /**
   * Rolling window for the title playing, and all titles together. The TV
   * shares a few GB of flash with every app: 1 GiB + 1.5 GiB filled it
   * ("Insufficient storage space"). 512 MiB is ~8 min of 1080p ahead.
   */
  titleCacheBytes: 512 * MiB,
  /**
   * Only the title playing is kept: every other title's cache is deleted when
   * the app starts and when another title starts. Resuming later downloads
   * again from where it stopped (history remembers the torrent).
   */
  cacheBudgetBytes: 0,
  maxAgeMs: 7 * 24 * 3600 * 1000,
  /**
   * 4 threads verify 3-4x faster than one core, but the TV also decodes video
   * and draws the screens: 3 leave a core for them (docs/tv-runtime.md).
   */
  hashWorkers: 3,
  /** Its own per installed app (src/shared/identity.ts), so two engines can run at once. */
  peerPort: APP.peerPort,
  trackers: [
    'udp://tracker.opentrackr.org:1337/announce',
    'udp://open.stealth.si:80/announce',
    'udp://tracker.torrent.eu.org:451/announce',
    'udp://explodie.org:6969/announce',
    'udp://tracker.openbittorrent.com:6969/announce',
    'udp://exodus.desync.com:6969/announce',
  ],
};
