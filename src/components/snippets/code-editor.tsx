"use client";

import { type KeyboardEvent, useLayoutEffect, useMemo, useRef } from "react";
import {
  type EditResult,
  type Indent,
  indent,
  newline,
  outdent,
} from "@/lib/code-editor";
import { countLines } from "@/lib/snippets";
import { cn } from "@/lib/utils";
import { CODE_TAB_SIZE, CODE_TEXT, lineNumbersText } from "./line-numbers";

/**
 * Editor de texto com números de linha. É um <textarea> (rápido com arquivos
 * grandes, funciona com colar/IME/leitor de tela) com uma coluna de números
 * ao lado, rolando junto. Sem quebra de linha, para o número bater com a linha.
 *
 * Tab/Shift+Tab indentam, Enter mantém a indentação. Esc e depois Tab sai do
 * campo (senão o teclado ficaria preso aqui).
 */
export function CodeEditor({
  value,
  onChange,
  indent: config,
  label,
  invalid = false,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  indent: Indent;
  label: string;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const numerosRef = useRef<HTMLPreElement>(null);
  const selecaoRef = useRef<{ start: number; end: number } | null>(null);
  const tabSaiRef = useRef(false);
  const numeros = useMemo(() => lineNumbersText(countLines(value)), [value]);

  // Depois de uma edição por tecla, devolve o cursor onde a função calculou.
  useLayoutEffect(() => {
    const sel = selecaoRef.current;
    if (sel && areaRef.current) {
      areaRef.current.setSelectionRange(sel.start, sel.end);
      selecaoRef.current = null;
    }
  });

  function aplicar(r: EditResult) {
    selecaoRef.current = { start: r.start, end: r.end };
    onChange(r.value);
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    const {
      value: texto,
      selectionStart: ini,
      selectionEnd: fim,
    } = e.currentTarget;
    if (e.nativeEvent.isComposing) return;

    if (e.key === "Escape") {
      tabSaiRef.current = true;
      return;
    }
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (tabSaiRef.current) return; // deixa o Tab mover o foco
      e.preventDefault();
      aplicar(
        e.shiftKey
          ? outdent(texto, ini, fim, config)
          : indent(texto, ini, fim, config),
      );
      return;
    }
    tabSaiRef.current = false;
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      aplicar(newline(texto, ini, fim, config));
    }
  }

  return (
    <div
      className={cn(
        "flex h-[28rem] min-h-40 resize-y overflow-hidden bg-surface text-foreground",
        CODE_TEXT,
      )}
    >
      {/* O padding de baixo cobre a barra de rolagem horizontal do campo, para os dois terminarem juntos. */}
      <pre
        ref={numerosRef}
        aria-hidden
        className="shrink-0 overflow-hidden border-r border-border bg-surface-muted px-3 pt-3 pb-8 text-right text-muted-foreground select-none"
      >
        {numeros}
      </pre>
      <textarea
        ref={areaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={aoTeclar}
        onBlur={() => {
          tabSaiRef.current = false;
        }}
        onScroll={(e) => {
          if (numerosRef.current) {
            numerosRef.current.scrollTop = e.currentTarget.scrollTop;
          }
        }}
        aria-label={label}
        aria-invalid={invalid || undefined}
        // biome-ignore lint/a11y/noAutofocus: o arquivo recém-criado recebe o foco para já digitar.
        autoFocus={autoFocus}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        data-gramm="false"
        placeholder="Cole ou escreva o texto aqui…"
        style={{ tabSize: CODE_TAB_SIZE }}
        className="min-w-0 flex-1 resize-none overflow-auto bg-transparent px-4 py-3 whitespace-pre text-foreground outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}
