/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_FORCE_DEMO?: string;
  /** "false" keeps the local assistant even with Supabase configured. */
  readonly VITE_ASSISTANT_LLM?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  /** Exposed by electron/preload.cjs when running inside the desktop app. */
  mycockpit?: {
    platform: string;
    isDesktop: true;
    printToPDF: (fileName: string) => Promise<string | null>;
    /** Colour of the window buttons: light on a dark screen and vice versa (see app/TitleBar.tsx). */
    setTitleBar: (dark: boolean) => void;
  };
}
