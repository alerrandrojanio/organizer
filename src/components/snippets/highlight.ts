import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import powershell from "highlight.js/lib/languages/powershell";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import scss from "highlight.js/lib/languages/scss";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

/**
 * Realce de sintaxe (highlight.js só com as linguagens que o app reconhece).
 * Fica num módulo à parte, carregado sob demanda: a lista de snippets não
 * baixa esse código.
 */
const LINGUAGENS = {
  bash,
  c,
  cpp,
  csharp,
  css,
  diff,
  dockerfile,
  go,
  ini,
  java,
  javascript,
  json,
  kotlin,
  markdown,
  php,
  powershell,
  python,
  ruby,
  rust,
  scss,
  sql,
  swift,
  typescript,
  xml,
  yaml,
};

for (const [nome, definicao] of Object.entries(LINGUAGENS)) {
  hljs.registerLanguage(nome, definicao);
}

/** Acima disso o realce travaria a aba: o arquivo aparece sem cor. */
export const MAX_HIGHLIGHT_CHARS = 300_000;

/**
 * HTML do código com <span class="hljs-…">. O highlight.js escapa o texto,
 * então o resultado é seguro para `dangerouslySetInnerHTML`. Mantém as quebras
 * de linha e a indentação, então os números de linha continuam alinhados.
 */
export function highlightCode(code: string, language: string): string | null {
  if (code.length > MAX_HIGHLIGHT_CHARS || !hljs.getLanguage(language)) {
    return null;
  }
  try {
    return hljs.highlight(code, { language, ignoreIllegals: true }).value;
  } catch {
    return null;
  }
}
