/**
 * Edição de código num <textarea>: funções puras que recebem o texto e a
 * seleção e devolvem o novo texto e a nova seleção. O componente só aplica.
 */

export type Indent = { kind: "spaces" | "tab"; size: number };
export type EditResult = { value: string; start: number; end: number };

export const DEFAULT_INDENT: Indent = { kind: "spaces", size: 2 };

/** O que é inserido a cada nível de indentação. */
export function indentUnit(indent: Indent): string {
  return indent.kind === "tab" ? "\t" : " ".repeat(indent.size);
}

/** Início da linha que contém a posição. */
function lineStart(value: string, pos: number): number {
  return value.lastIndexOf("\n", pos - 1) + 1;
}

/** Fim (antes do \n) da linha que contém a posição. */
function lineEnd(value: string, pos: number): number {
  const i = value.indexOf("\n", pos);
  return i === -1 ? value.length : i;
}

/**
 * Tab: sem seleção, insere a indentação; com seleção de várias linhas,
 * indenta todas elas.
 */
export function indent(
  value: string,
  start: number,
  end: number,
  config: Indent,
): EditResult {
  const unit = indentUnit(config);
  const multilinha = value.slice(start, end).includes("\n");
  if (start === end || !multilinha) {
    // Em espaços, completa até a próxima coluna múltipla do tamanho.
    let insere = unit;
    if (config.kind === "spaces") {
      const coluna = start - lineStart(value, start);
      insere = " ".repeat(config.size - (coluna % config.size));
    }
    const novo = value.slice(0, start) + insere + value.slice(end);
    const pos = start + insere.length;
    return { value: novo, start: pos, end: pos };
  }

  const inicio = lineStart(value, start);
  // Seleção terminando no começo de uma linha não inclui essa linha.
  const fimRef = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const fim = lineEnd(value, fimRef);
  const bloco = value.slice(inicio, fim);
  const linhas = bloco.split("\n");
  const novoBloco = linhas.map((l) => unit + l).join("\n");
  return {
    value: value.slice(0, inicio) + novoBloco + value.slice(fim),
    start: start + unit.length,
    end: end + unit.length * linhas.length,
  };
}

/** Quanto da indentação de uma linha pode ser removido (um nível). */
function removable(line: string, config: Indent): number {
  if (line.startsWith("\t")) return 1;
  let n = 0;
  while (n < config.size && line[n] === " ") n++;
  return n;
}

/** Shift+Tab: tira um nível de indentação das linhas da seleção. */
export function outdent(
  value: string,
  start: number,
  end: number,
  config: Indent,
): EditResult {
  const inicio = lineStart(value, start);
  const fimRef = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const fim = lineEnd(value, fimRef);
  const linhas = value.slice(inicio, fim).split("\n");
  const remocoes = linhas.map((l) => removable(l, config));
  const novoBloco = linhas.map((l, i) => l.slice(remocoes[i])).join("\n");
  const total = remocoes.reduce((a, b) => a + b, 0);
  return {
    value: value.slice(0, inicio) + novoBloco + value.slice(fim),
    start: Math.max(inicio, start - remocoes[0]),
    end: Math.max(inicio, end - total),
  };
}

/**
 * Enter: abre a nova linha com a mesma indentação da atual. Se o cursor vem
 * depois de "{", "(" ou "[", aumenta um nível; se há o fechamento logo depois,
 * coloca-o numa linha própria.
 */
export function newline(
  value: string,
  start: number,
  end: number,
  config: Indent,
): EditResult {
  const inicio = lineStart(value, start);
  const atual = value.slice(inicio, start);
  const base = /^[ \t]*/.exec(atual)?.[0] ?? "";
  const antes = value[start - 1];
  const depois = value[end];
  const abre = antes === "{" || antes === "(" || antes === "[";
  const fecha =
    (antes === "{" && depois === "}") ||
    (antes === "(" && depois === ")") ||
    (antes === "[" && depois === "]");

  const nivel = abre ? base + indentUnit(config) : base;
  const insere = `\n${nivel}`;
  if (fecha) {
    const resto = `\n${base}`;
    const novo = value.slice(0, start) + insere + resto + value.slice(end);
    const pos = start + insere.length;
    return { value: novo, start: pos, end: pos };
  }
  const novo = value.slice(0, start) + insere + value.slice(end);
  const pos = start + insere.length;
  return { value: novo, start: pos, end: pos };
}
