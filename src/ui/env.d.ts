/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set by scripts/build.mjs --dev. */
  readonly BINGEIT_DEV?: boolean;
  /** Set by scripts/build.mjs --app: which installed app this build is (src/shared/identity.ts). */
  readonly BINGEIT_APP?: string;
}
