"use client";

import { useEffect, useState } from "react";
import { languageForFilename } from "@/lib/code-language";
import { countLines } from "@/lib/snippets";
import { cn } from "@/lib/utils";
import { CODE_TAB_SIZE, CODE_TEXT, lineNumbersText } from "./line-numbers";

/**
 * Texto de um arquivo com números de linha, somente leitura. A indentação é
 * preservada (`pre`) e linhas longas rolam na horizontal em vez de quebrar,
 * então cada número continua alinhado à sua linha.
 *
 * O texto aparece logo, sem cor; o realce de sintaxe (pela extensão do
 * arquivo) entra em seguida, sem travar a tela.
 */
export function CodeView({
  content,
  filename,
}: {
  content: string;
  filename: string;
}) {
  const [realce, setRealce] = useState<{
    content: string;
    html: string;
  } | null>(null);

  useEffect(() => {
    const linguagem = languageForFilename(filename);
    if (!linguagem) return;
    let cancelado = false;
    import("./highlight").then(({ highlightCode }) => {
      if (cancelado) return;
      const html = highlightCode(content, linguagem);
      if (html !== null) setRealce({ content, html });
    });
    return () => {
      cancelado = true;
    };
  }, [content, filename]);

  // Só usa o realce se for do texto que está na tela.
  const html = realce?.content === content ? realce.html : null;

  return (
    <div
      className={cn(
        "max-h-[70vh] overflow-auto bg-surface text-foreground",
        CODE_TEXT,
      )}
    >
      <div className="flex min-w-max">
        <pre
          aria-hidden
          className="sticky left-0 z-10 shrink-0 border-r border-border bg-surface-muted px-3 py-3 text-right text-muted-foreground select-none"
        >
          {lineNumbersText(countLines(content))}
        </pre>
        <pre
          className="min-w-0 flex-1 px-4 py-3"
          style={{ tabSize: CODE_TAB_SIZE }}
        >
          {html !== null ? (
            <code
              className="hljs"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: saída do highlight.js, que escapa o texto do arquivo.
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <code>{content}</code>
          )}
        </pre>
      </div>
    </div>
  );
}
