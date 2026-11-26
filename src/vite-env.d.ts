/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_FORCE_DEMO?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  /** Exposed by electron/preload.cjs when running inside the desktop app. */
  mycockpit?: { platform: string; isDesktop: true; printToPDF: (fileName: string) => Promise<string | null> };
}
