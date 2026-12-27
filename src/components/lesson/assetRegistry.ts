// Реєстр ілюстрацій для слів (500 слів: 9 AI-ілюстрацій WebP + 488 тематичних SVG-емблем).
// Мапа генерується скриптом tools/generate_word_svgs.py у src/assets/img/word-manifest.json.
import manifest from 'src/assets/img/word-manifest.json';

export type ImageTier = 'ai' | 'svg';

interface ManifestItem {
  file: string;
  tier: ImageTier;
  ainu: string;
  category: string;
}

const rawUrls = import.meta.glob<string>('../../assets/img/**/*.{webp,svg}', {
  query: '?url',
  import: 'default',
  eager: true,
});

const fileUrlMap = new Map<string, string>();
for (const [path, url] of Object.entries(rawUrls)) {
  const rel = path.replace(/^.*\/assets\/img\//, '');
  fileUrlMap.set(rel, url);
}

const items = manifest.items as Record<string, ManifestItem>;

function stripDiacritics(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

const normalizedLookup = new Map<string, ManifestItem>();
for (const [k, item] of Object.entries(items)) {
  const low = k.trim().toLowerCase();
  if (!normalizedLookup.has(low)) normalizedLookup.set(low, item);
  const plain = stripDiacritics(low);
  if (!normalizedLookup.has(plain)) normalizedLookup.set(plain, item);
}

function resolveItem(lemma: string): ManifestItem | null {
  if (!lemma) return null;
  const low = lemma.trim().toLowerCase();
  const direct = items[low] || normalizedLookup.get(low);
  if (direct) return direct;

  const plain = stripDiacritics(low);
  const byPlain = normalizedLookup.get(plain);
  if (byPlain) return byPlain;

  // Якщо слово у форматі "tek / teke" або "ruyanpe, apto" — перевіряємо кожну частину.
  if (/[/,]/.test(low)) {
    for (const part of low.split(/[/,]/)) {
      const p = part.trim();
      if (!p) continue;
      const found = normalizedLookup.get(p) || normalizedLookup.get(stripDiacritics(p));
      if (found) return found;
    }
  }
  return null;
}

export function imageForLemma(lemma: string): string | null {
  const item = resolveItem(lemma);
  if (!item) return null;
  return fileUrlMap.get(item.file) || null;
}

export function imageTierForLemma(lemma: string): ImageTier | null {
  return resolveItem(lemma)?.tier || null;
}

export function imageFileForLemma(lemma: string): string | null {
  return resolveItem(lemma)?.file || null;
}

/** Список унікальних AI-ілюстрованих слів (пріоритет для вправи «4 картинки»). */
export const IMAGE_WORDS: { key: string; ainu: string; file: string; tier: ImageTier }[] = (() => {
  const seenFiles = new Set<string>();
  const out: { key: string; ainu: string; file: string; tier: ImageTier }[] = [];
  for (const [key, item] of Object.entries(items)) {
    if (item.tier !== 'ai' || seenFiles.has(item.file)) continue;
    seenFiles.add(item.file);
    out.push({ key, ainu: item.ainu, file: item.file, tier: item.tier });
  }
  return out;
})();

/** Повертає список унікальних слів із зображеннями заданого рівня (ai/svg) для дистракторів. */
export function illustratedWordsByTier(
  tier: ImageTier,
): { key: string; ainu: string; file: string }[] {
  const seenFiles = new Set<string>();
  const out: { key: string; ainu: string; file: string }[] = [];
  for (const [key, item] of Object.entries(items)) {
    if (item.tier !== tier || seenFiles.has(item.file)) continue;
    seenFiles.add(item.file);
    out.push({ key, ainu: item.ainu, file: item.file });
  }
  return out;
}

/** Загальна кількість прив'язаних слів у маніфесті. */
export const TOTAL_ILLUSTRATED_WORDS = manifest.primaryCount;
