// The BingeIt logo (chosen 2026-11-27, design/north-star/logos.js): the name in a
// cinema serif, the bowl of the g a film reel, a progress bar beneath it.
let uid = 0;
const ANGLES = [0, 72, 144, 216, 288].map((d) => ((d - 90) * Math.PI) / 180);

export function Logo(props: { size: 'navsize' | 'big' }) {
  const mask = `logo-reel-${++uid}`;
  return (
    <span class={`word serif scrub ${props.size}`} role="img" aria-label="BingeIt">
      <span aria-hidden="true">
        Bin
        <svg class="glyph" viewBox="0 0 56 84" style={{ height: '.82em', width: '.55em', 'vertical-align': '-0.24em', margin: '0 .01em' }}>
          <defs>
            <mask id={mask} maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
              <rect x="-20" y="-20" width="140" height="140" fill="#fff" />
              {ANGLES.map((a) => (
                <circle cx={(26 + Math.cos(a) * 13).toFixed(2)} cy={(30 + Math.sin(a) * 13).toFixed(2)} r="5" fill="#000" />
              ))}
              <circle cx="26" cy="30" r="2.25" fill="#000" />
            </mask>
          </defs>
          <circle cx="26" cy="30" r="25" fill="currentColor" mask={`url(#${mask})`} />
          <path d="M50 22 V62 Q50 80 30 80 Q14 80 8 72" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />
        </svg>
        e<span class="it">It</span>
      </span>
      <span class="lbar" aria-hidden="true">
        <i />
        <b />
      </span>
    </span>
  );
}
