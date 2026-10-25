import { capitalize, normalizeText, truncateWords } from "./text";

/**
 * Captura rápida de ideias: o usuário digita ou dita um texto corrido e o app
 * separa título, resumo e palavras-chave, sem formulário.
 */

export const MAX_TITLE_LENGTH = 80;
export const MAX_TAGS = 8;
const AUTO_TAGS = 3;

export type ParsedIdea = {
  title: string;
  summary: string | null;
  tags: string[];
};

// Palavras frequentes que não dizem nada sobre o assunto da ideia.
const STOPWORDS = new Set(
  (
    "a o as os um uma uns umas de da do das dos em na no nas nos por pela pelo " +
    "para pra com sem sobre entre ate apos e ou mas que se como quando onde " +
    "porque pois ja nao sim mais menos muito muita muitos muitas pouco tambem " +
    "isso isto esse essa este esta aquele aquela ele ela eles elas eu voce " +
    "nos meu minha seu sua nosso nossa ser estar ter fazer ideia ideias " +
    "coisa coisas algo alguma algum talvez depois antes agora sempre nunca " +
    "cada todo toda todos todas outro outra entao tipo assim aqui ali la " +
    "pode poderia deve devia seria sera quero queria precisa preciso vai " +
    "vamos tem temos foi era sao estao sobre ainda bem bom boa melhor"
  ).split(/\s+/),
);

/** "#Marketing," → "marketing". Mantém acentos, tira o "#" e a pontuação. */
export function normalizeTag(tag: string): string {
  return tag
    .trim()
    .replace(/^#+/, "")
    .replace(/[^\p{L}\p{N}_-]+/gu, "")
    .toLowerCase();
}

/** Tags limpas, sem repetição (ignorando acentos) e no máximo MAX_TAGS. */
export function cleanTags(tags: string[]): string[] {
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const bruta of tags) {
    const tag = normalizeTag(bruta);
    const chave = normalizeText(tag);
    if (!tag || vistas.has(chave)) continue;
    vistas.add(chave);
    resultado.push(tag);
    if (resultado.length === MAX_TAGS) break;
  }
  return resultado;
}

/**
 * Palavras-chave automáticas: as palavras de 4+ letras que mais se repetem
 * (empate: a que aparece primeiro), fora as palavras vazias.
 */
export function suggestKeywords(texto: string, limite = AUTO_TAGS): string[] {
  const contagem = new Map<
    string,
    { palavra: string; n: number; ordem: number }
  >();
  const palavras = texto.match(/[\p{L}][\p{L}\p{N}-]*/gu) ?? [];
  palavras.forEach((bruta, ordem) => {
    const palavra = bruta.toLowerCase();
    const chave = normalizeText(palavra);
    if (chave.length < 4 || STOPWORDS.has(chave)) return;
    const atual = contagem.get(chave);
    if (atual) atual.n += 1;
    else contagem.set(chave, { palavra, n: 1, ordem });
  });
  return [...contagem.values()]
    .sort((a, b) => b.n - a.n || a.ordem - b.ordem)
    .slice(0, limite)
    .map((c) => c.palavra);
}

/**
 * Separa um texto livre em título, resumo e tags.
 *
 * - `#hashtags` viram tags e saem do texto. Sem hashtags, as tags são
 *   sugeridas a partir das palavras mais relevantes.
 * - O título é a primeira frase (ou linha). Ditado costuma vir sem pontuação:
 *   aí o título é o começo do texto, cortado sem quebrar palavra, e o texto
 *   inteiro vira o resumo.
 */
export function parseIdeaInput(texto: string): ParsedIdea {
  const hashtags = texto.match(/#[\p{L}\p{N}_-]+/gu) ?? [];
  const limpo = texto
    .replace(/#[\p{L}\p{N}_-]+/gu, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

  const tags =
    hashtags.length > 0 ? cleanTags(hashtags) : suggestKeywords(limpo);

  if (!limpo) {
    return {
      title: tags[0] ? capitalize(tags[0]) : "Ideia sem título",
      summary: null,
      tags,
    };
  }

  const fimDaFrase = /[.!?](?:\s|$)|\n/.exec(limpo);
  const primeira = fimDaFrase ? limpo.slice(0, fimDaFrase.index).trim() : limpo;
  const resto = fimDaFrase ? limpo.slice(fimDaFrase.index + 1).trim() : "";

  if (primeira.length <= MAX_TITLE_LENGTH) {
    return {
      title: capitalize(primeira),
      summary: resto ? capitalize(resto) : null,
      tags,
    };
  }

  return {
    title: capitalize(truncateWords(primeira, 60)),
    summary: capitalize(limpo),
    tags,
  };
}

type Searchable = { title: string; tags: string[] };

/**
 * Busca instantânea por título e palavras-chave. Cada termo digitado precisa
 * aparecer em algum dos dois (ignora acentos e caixa); termos com "#" olham só
 * as tags.
 */
export function filterIdeas<T extends Searchable>(
  ideias: T[],
  busca: string,
): T[] {
  const termos = normalizeText(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return ideias;

  return ideias.filter((ideia) => {
    const titulo = normalizeText(ideia.title);
    const tags = ideia.tags.map(normalizeText);
    return termos.every((termo) => {
      if (termo.startsWith("#")) {
        const t = termo.slice(1);
        return t === "" || tags.some((tag) => tag.includes(t));
      }
      return titulo.includes(termo) || tags.some((tag) => tag.includes(termo));
    });
  });
}
