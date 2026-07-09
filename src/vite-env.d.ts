/// <reference types="vite/client" />

declare const __BUILD__: string

interface ImportMetaEnv {
  // 구글 드라이브 백업용 OAuth 웹 클라이언트 ID (공개값). 없으면 드라이브 기능 비활성.
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
