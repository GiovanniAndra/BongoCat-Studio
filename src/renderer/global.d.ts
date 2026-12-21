import type { BongoStudioApi } from '../preload/preload';

declare global {
  interface Window {
    bongoApi: BongoStudioApi;
  }
}

export {};
