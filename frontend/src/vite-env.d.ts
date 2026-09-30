/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base da API. Padrão: '/api' (proxy do Vite em dev, nginx em produção). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
