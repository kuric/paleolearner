import { appDataDir, join } from '@tauri-apps/api/path';
import { convertFileSrc } from '@tauri-apps/api/core';
import { isTauriRuntime } from 'src/boot/database';

export function useMedia() {
  async function getPackAssetUrl(langCode: string, relativePath: string): Promise<string> {
    if (!relativePath) return '';
    // Аудіо (audio/*.opus) — в embedded-асетах (frontendDist = dist/spa): у браузері це
    // `./audio/...`, у Tauri Android/iOS — `http://tauri.localhost/audio/...` через той
    // самий frontend asset protocol. Резолвимо відносно document.baseURI однаково для
    // всіх платформ; appData/packs/<lang>/... тримаємо фолбеком (імпорт пакетів).
    const resolved = (() => {
      try {
        if (typeof document !== 'undefined' && document.baseURI) {
          return new URL(relativePath, document.baseURI).href;
        }
      } catch {
        /* ignore */
      }
      return relativePath;
    })();

    if (!isTauriRuntime()) {
      return resolved.startsWith('/') || resolved.includes('://') ? resolved : `/${relativePath}`;
    }

    // Tauri: спершу embedded-асет (HEAD → ok), інакше — пакет у appData.
    try {
      const res = await fetch(resolved, { method: 'HEAD' });
      if (res.ok) return resolved;
    } catch {
      /* ignore */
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
