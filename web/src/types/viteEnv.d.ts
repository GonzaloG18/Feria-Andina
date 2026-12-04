interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly VITE_API_URL?: string;
  readonly VITE_COOPERATIVA_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
