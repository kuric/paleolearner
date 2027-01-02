import { ref } from 'vue';
import { getActiveLangCode, getLanguageDb } from 'src/boot/database';
import { useMedia } from 'src/composables/useMedia';

const audioCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;

function normalizeKey(phrase: string): string {
  return phrase.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Альтернативні ключі пошуку: `tek / teke` -> ще й `tek`, `teke`. */
function keyVariants(key: string): string[] {
  const out = [key];
  const parts = key
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    for (const p of parts) if (!out.includes(p)) out.push(p);
  }
  return out;
}

export function usePhraseAudio() {
  const isPlaying = ref(false);
  const playingPhrase = ref<string | null>(null);
  const { getPackAssetUrl } = useMedia();

  async function speak(phrase: string) {
    const key = normalizeKey(phrase);
    if (!key) return;

    // Зупиняємо попередній звук, якщо він ще грає
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }

    let url = audioCache.get(key);

    if (!url) {
      try {
        const lang = await getActiveLangCode();
        const db = await getLanguageDb(lang);
        // Після оптимізації БД (OptimizeDB.md) в audio_clips лише відносний шлях файлу.
        // Ключ шукаємо точний, а далі — варіанти (`tek / teke` → `tek`, `teke`).
        let filePath = '';
        for (const k of keyVariants(key)) {
          const rows = await db.select<Array<{ file_path: string }>>(
            'SELECT file_path FROM audio_clips WHERE phrase_key = ? LIMIT 1',
            [k],
          );
          if (rows.length && rows[0].file_path) {
            filePath = rows[0].file_path;
            break;
          }
        }
        // ще спробуємо перше слово (деякі ключі — з уточненням у дужках/двокрапкою)
        if (!filePath) {
          const first = key.split(/[\s,:(]+/)[0];
          if (first && first !== key) {
            const rows = await db.select<Array<{ file_path: string }>>(
              'SELECT file_path FROM audio_clips WHERE phrase_key = ? LIMIT 1',
              [first],
            );
            if (rows.length && rows[0].file_path) filePath = rows[0].file_path;
          }
        }

        if (!filePath) {
          console.warn('Озвучку не знайдено в БД для фрази:', phrase);
          return;
        }

        // Аудіо в embedded-асетах: у браузері — ./audio/*.opus (із public/),
        // у Tauri — http://tauri.localhost/audio/*.opus (той самий frontend asset
        // protocol; фолбек — appData/packs/<lang>/... для імпортованих пакетів).
        url = await getPackAssetUrl(lang, filePath);
        if (!url) {
          console.warn('Не вдалося сформувати URL аудіо для фрази:', phrase);
          return;
        }
        audioCache.set(key, url);
      } catch (e) {
        console.error('Помилка завантаження аудіо з БД:', e);
        return;
      }
    }

    const audio = new Audio(url);
    currentAudio = audio;
    isPlaying.value = true;
    playingPhrase.value = phrase;

    audio.onended = () => {
      isPlaying.value = false;
      playingPhrase.value = null;
    };
    audio.onerror = () => {
      isPlaying.value = false;
      playingPhrase.value = null;
    };

    await audio.play();
  }

  return {
    speak,
    isPlaying,
    playingPhrase,
  };
}
