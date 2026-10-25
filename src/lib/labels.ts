import { normalizeText } from "./text";

/** Tons das etiquetas: os mesmos dos eventos, para ficar tudo na paleta. */
const TONS = [
  "bg-ev-orange text-ev-orange-fg",
  "bg-ev-green text-ev-green-fg",
  "bg-ev-blue text-ev-blue-fg",
  "bg-ev-purple text-ev-purple-fg",
  "bg-ev-neutral text-ev-neutral-fg",
] as const;

/**
 * Cor estável de uma etiqueta, tirada do próprio nome: "cliente x" tem sempre
 * a mesma cor, sem o usuário precisar escolher.
 */
export function labelTone(nome: string): string {
  let hash = 0;
  for (const c of normalizeText(nome)) {
    hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  }
  return TONS[hash % TONS.length];
}

/** Máximo de etiquetas por tarefa. */
export const MAX_LABELS = 8;

/**
 * Etiquetas como o usuário escreveu, só arrumadas: minúsculas, sem "#" no
 * começo, espaços simples ("cliente x" continua "cliente x"), sem repetição
 * (ignorando acentos) e no máximo MAX_LABELS.
 */
export function cleanLabels(brutas: string[]): string[] {
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const bruta of brutas) {
    const label = bruta
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
      .slice(0, 30);
    const chave = normalizeText(label);
    if (!label || vistas.has(chave)) continue;
    vistas.add(chave);
    resultado.push(label);
    if (resultado.length === MAX_LABELS) break;
  }
  return resultado;
}
