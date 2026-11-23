"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { countLines } from "@/lib/snippets";
import { CodeView } from "./code-view";

/** Um arquivo do snippet: nome, nº de linhas, botão de copiar tudo e o texto numerado. */
export function FileCard({
  filename,
  content,
}: {
  filename: string;
  content: string;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (await copyText(content)) {
      setCopiado(true);
      toast.success("Texto copiado.");
      setTimeout(() => setCopiado(false), 2000);
    } else {
      toast.error("Não foi possível copiar. Selecione o texto e copie à mão.");
    }
  }

  return (
    <section
      aria-label={filename}
      className="overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <header className="flex items-center gap-3 border-b border-border bg-surface-muted/60 px-3 py-2">
        <h2
          className="min-w-0 flex-1 truncate font-mono text-sm font-medium"
          title={filename}
        >
          {filename}
        </h2>
        <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
          {countLines(content).toLocaleString("pt-BR")} linhas
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={copiar}
          aria-label={`Copiar o texto de ${filename}`}
        >
          {copiado ? (
            <Check className="size-4 text-success" />
          ) : (
            <Copy className="size-4" />
          )}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </header>
      <CodeView content={content} filename={filename} />
    </section>
  );
}
