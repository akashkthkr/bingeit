import { Logo } from './Logo';

/** The launch screen: logo and tagline while Home loads; it fades out, then the caller removes it. */
export function Splash(props: { leaving: boolean }) {
  return (
    <div class="splash" classList={{ gone: props.leaving }} data-testid="splash">
      <Logo size="big" />
      <div class="tagline">Keep watching</div>
    </div>
  );
}
