/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCK?: string;
  readonly VITE_API_PROXY_TARGET?: string;
  readonly VITE_NURSE_WEB_URL?: string;
  /** 'true' (chỉ dev): hiện nút giả lập cổng thanh toán khi chạy API thật ở local. */
  readonly VITE_ENABLE_PAYMENT_SIMULATOR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
