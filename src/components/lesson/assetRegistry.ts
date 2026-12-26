// Асоціація словникових лем з локальними картинками (згенеровані для демо-вправ).
// Ключі — нижній регістр леми айну.
import wakka from 'src/assets/img/wakka.png';
import cise from 'src/assets/img/cise.png';
import seta from 'src/assets/img/seta.png';
import cep from 'src/assets/img/cep.png';
import kim from 'src/assets/img/kim.png';
import ape from 'src/assets/img/ape.png';
import tree from 'src/assets/img/tree.png';
import sik from 'src/assets/img/sik.png';
import tek from 'src/assets/img/tek.png';
import re from 'src/assets/img/re.png';

export const WORD_IMAGES: Record<string, string> = {
  wakka: wakka,
  cise: cise,
  seta: seta,
  cep: cep,
  kim: kim,
  ape: ape,
  tree: tree,
  sik: sik,
  tek: tek,
  re: re,
};

export function imageForLemma(lemma: string): string | null {
  return WORD_IMAGES[lemma.trim().toLowerCase()] || null;
}

/** Список лем із картинками (для генерування вправи «4 картинки»). */
export const IMAGE_WORDS: { key: string; ainu: string }[] = [
  { key: 'wakka', ainu: 'Wakka' },
  { key: 'cise', ainu: 'Cise' },
  { key: 'seta', ainu: 'Seta' },
  { key: 'cep', ainu: 'Cep' },
  { key: 'kim', ainu: 'Kim' },
  { key: 'ape', ainu: 'Ape' },
];
