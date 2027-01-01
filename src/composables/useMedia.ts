import { convertFileSrc } from '@tauri-apps/api/core';
import { appDataDir, join } from '@tauri-apps/api/path';
import { isTauriRuntime } from 'src/boot/database';

export function useMedia() {
  async function getPackAssetUrl(langCode: string, relativePath: string): Promise<string> {
    if (!relativePath) return '';
    if (!isTauriRuntime()) {
      // У веб-режимі — відносно сторінки (публічні файли з public/ лежать у корені dist/spa),
      // щоб працювало й при роздачі з підкаталогу (publicPath: './').
      if (typeof document !== 'undefined' && document.baseURI) {
        try {
          return new URL(relativePath, document.baseURI).href;
        } catch {
          /* ignore */
        }
      }
      return `/${relativePath}`;
    }
    const base = await appDataDir();
    const fullPath = await join(base, 'packs', langCode, relativePath);
    return convertFileSrc(fullPath);
  }

  async function playPackAudio(langCode: string, relativePath: string, enabled = true) {
    if (!enabled || !relativePath) return;
    try {
      const url = await getPackAssetUrl(langCode, relativePath);
      if (!url) return;
      const audio = new Audio(url);
      await audio.play().catch((e) => console.warn('Audio play blocked:', e));
    } catch (e) {
      console.warn('playPackAudio:', e);
    }
  }

  return { getPackAssetUrl, playPackAudio };
}
