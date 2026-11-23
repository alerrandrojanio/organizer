"use client";

import { useAuth } from "@clerk/nextjs";
import { FilePlus2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, inputClasses } from "@/components/ui/field";
import { DEFAULT_INDENT, type Indent } from "@/lib/code-editor";
import { ROUTES } from "@/lib/routes";
import { createSnippetSchema, updateSnippetSchema } from "@/lib/schemas";
import { enqueueSnippet } from "@/lib/snippet-queue";
import { notifySnippetQueueChange } from "@/lib/snippet-queue-flush";
import {
  countLines,
  MAX_DESCRIPTION_CHARS,
  MAX_FILENAME_CHARS,
  MAX_SNIPPET_FILES,
  SNIPPET_EXPIRIES,
  SNIPPET_EXPIRY_LABELS,
  type SnippetExpiry,
} from "@/lib/snippets";
import type { SnippetDetail } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createSnippet, updateSnippet } from "@/server/actions/snippets";
import { CodeEditor } from "./code-editor";

type FileDraft = { key: number; filename: string; content: string };
type ExpiryChoice = SnippetExpiry | "keep";

const INDENT_SIZES = [2, 4, 8] as const;

/**
 * Criar ou editar um snippet: descrição, um ou mais arquivos (cada um com seu
 * editor numerado) e quando apagar sozinho. Com `snippet`, edita o existente.
 */
export function SnippetEditor({
  snippet,
  currentExpiryText,
}: {
  snippet?: SnippetDetail;
  /** Ex.: "Expira em 3 dias"; aparece na opção "manter" da edição. */
  currentExpiryText?: string;
}) {
  const router = useRouter();
  const { userId } = useAuth();
  const proximaChave = useRef(0);

  const [descricao, setDescricao] = useState(snippet?.description ?? "");
  const [arquivos, setArquivos] = useState<FileDraft[]>(() =>
    snippet
      ? snippet.files.map((f, i) => ({
          key: i,
          filename: f.filename,
          content: f.content,
        }))
      : [{ key: 0, filename: "", content: "" }],
  );
  const [validade, setValidade] = useState<ExpiryChoice>(
    snippet ? "keep" : "never",
  );
  const [recuo, setRecuo] = useState<Indent>(DEFAULT_INDENT);
  const [erro, setErro] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<FileDraft | null>(null);
  const [focarChave, setFocarChave] = useState<number | null>(null);
  const [salvando, startTransition] = useTransition();

  // Chaves estáveis para a lista: continuam depois das iniciais.
  const chaveInicial = snippet ? snippet.files.length : 1;

  function alterarArquivo(key: number, parte: Partial<FileDraft>) {
    setErro(null);
    setArquivos((atual) =>
      atual.map((a) => (a.key === key ? { ...a, ...parte } : a)),
    );
  }

  function adicionarArquivo() {
    const key = chaveInicial + proximaChave.current++;
    setArquivos((atual) => [...atual, { key, filename: "", content: "" }]);
    setFocarChave(key);
  }

  function removerArquivo(arquivo: FileDraft) {
    // Arquivo com texto pede confirmação; vazio sai direto.
    if (arquivo.content.trim()) setRemovendo(arquivo);
    else confirmarRemocao(arquivo.key);
  }

  function confirmarRemocao(key: number) {
    setArquivos((atual) => atual.filter((a) => a.key !== key));
    setRemovendo(null);
  }

  function salvar() {
    const files = arquivos.map(({ filename, content }) => ({
      filename,
      content,
    }));
    // Mesmo schema do servidor: o aviso aparece antes de enviar.
    const conferido = snippet
      ? updateSnippetSchema.safeParse({
          id: snippet.id,
          description: descricao,
          expiry: validade,
          files,
        })
      : createSnippetSchema.safeParse({
          description: descricao,
          expiry: validade,
          files,
        });
    if (!conferido.success) {
      setErro(conferido.error.issues[0]?.message ?? "Dados inválidos.");
      return;
    }

    // Sem internet, um snippet novo fica guardado no navegador e é enviado
    // quando a conexão voltar (editar um existente exige conexão).
    const guardarOffline = () => {
      if (snippet || !userId) return false;
      try {
        enqueueSnippet(localStorage, {
          userId,
          description: descricao,
          expiry: validade as SnippetExpiry,
          files,
        });
      } catch {
        setErro(
          "Sem conexão e o texto não coube no armazenamento do navegador. Copie o texto e tente de novo com internet.",
        );
        return true;
      }
      notifySnippetQueueChange();
      toast.info(
        "Sem conexão: o snippet ficou guardado neste navegador e será enviado quando a internet voltar.",
      );
      router.push(ROUTES.snippets);
      return true;
    };

    startTransition(async () => {
      if (!navigator.onLine && guardarOffline()) return;
      let r: Awaited<ReturnType<typeof createSnippet>>;
      try {
        r = snippet
          ? await updateSnippet({
              id: snippet.id,
              description: descricao,
              expiry: validade,
              files,
            })
          : await createSnippet({
              description: descricao,
              expiry: validade as SnippetExpiry,
              files,
            });
      } catch {
        // Falha de rede no meio do envio.
        if (guardarOffline()) return;
        setErro("Sem conexão. Tente de novo quando a internet voltar.");
        return;
      }
      if (!r.ok) {
        setErro(r.error);
        toast.error(r.error);
        return;
      }
      toast.success(snippet ? "Snippet atualizado." : "Snippet criado.");
      router.push(`${ROUTES.snippets}/${r.data.id}`);
    });
  }

  const textoMantido = currentExpiryText
    ? `Manter como está (${currentExpiryText.toLowerCase()})`
    : "Manter como está";

  return (
    <div className="flex flex-col gap-4">
      <Field
        label="Descrição (opcional)"
        htmlFor="snippet-description"
        className="max-w-3xl"
      >
        <Input
          id="snippet-description"
          value={descricao}
          onChange={(e) => {
            setDescricao(e.target.value);
            setErro(null);
          }}
          maxLength={MAX_DESCRIPTION_CHARS}
          placeholder="Descrição do snippet…"
        />
      </Field>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Indentação" htmlFor="snippet-indent-kind">
          <select
            id="snippet-indent-kind"
            value={recuo.kind}
            onChange={(e) =>
              setRecuo({ ...recuo, kind: e.target.value as Indent["kind"] })
            }
            className={cn(inputClasses, "w-32")}
          >
            <option value="spaces">Espaços</option>
            <option value="tab">Tabulação</option>
          </select>
        </Field>
        <Field label="Tamanho" htmlFor="snippet-indent-size">
          <select
            id="snippet-indent-size"
            value={recuo.size}
            onChange={(e) =>
              setRecuo({ ...recuo, size: Number(e.target.value) })
            }
            className={cn(inputClasses, "w-20")}
          >
            {INDENT_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <p className="min-w-0 pb-2 text-xs text-muted-foreground">
          Tab indenta, Shift+Tab recua. Para sair do campo com o teclado, aperte
          Esc e depois Tab.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {arquivos.map((arquivo, i) => {
          const linhas = countLines(arquivo.content);
          return (
            <section
              key={arquivo.key}
              aria-label={`Arquivo ${i + 1}`}
              className="overflow-hidden rounded-2xl border border-border bg-surface"
            >
              <div className="flex items-center gap-2 border-b border-border bg-surface-muted/60 p-2">
                <Input
                  value={arquivo.filename}
                  onChange={(e) =>
                    alterarArquivo(arquivo.key, { filename: e.target.value })
                  }
                  maxLength={MAX_FILENAME_CHARS}
                  placeholder="Nome do arquivo com extensão… (ex.: app.ts)"
                  aria-label={`Nome do arquivo ${i + 1}`}
                  className="max-w-sm"
                />
                <span className="ml-auto shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                  {linhas.toLocaleString("pt-BR")}{" "}
                  {linhas === 1 ? "linha" : "linhas"}
                </span>
                {arquivos.length > 1 ? (
                  <Button
                    variant="danger-ghost"
                    size="icon"
                    onClick={() => removerArquivo(arquivo)}
                    aria-label={`Remover arquivo ${i + 1}`}
                    title="Remover arquivo"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
              <CodeEditor
                value={arquivo.content}
                onChange={(content) => alterarArquivo(arquivo.key, { content })}
                indent={recuo}
                label={`Conteúdo do arquivo ${arquivo.filename || i + 1}`}
                autoFocus={arquivo.key === focarChave}
              />
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <Button
          variant="outline"
          onClick={adicionarArquivo}
          disabled={arquivos.length >= MAX_SNIPPET_FILES}
          title={
            arquivos.length >= MAX_SNIPPET_FILES
              ? `Máximo de ${MAX_SNIPPET_FILES} arquivos por snippet`
              : undefined
          }
        >
          <FilePlus2 className="size-4" />
          Adicionar arquivo
        </Button>

        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Apagar automaticamente"
            htmlFor="snippet-expiry"
            hint="Depois desse prazo o snippet é excluído de vez."
          >
            <select
              id="snippet-expiry"
              value={validade}
              onChange={(e) => setValidade(e.target.value as ExpiryChoice)}
              className={cn(inputClasses, "w-80 max-w-full")}
            >
              {snippet ? <option value="keep">{textoMantido}</option> : null}
              {SNIPPET_EXPIRIES.map((v) => (
                <option key={v} value={v}>
                  {snippet && v !== "never"
                    ? `${SNIPPET_EXPIRY_LABELS[v]} a partir de agora`
                    : SNIPPET_EXPIRY_LABELS[v]}
                </option>
              ))}
            </select>
          </Field>
          <Link
            href={
              snippet ? `${ROUTES.snippets}/${snippet.id}` : ROUTES.snippets
            }
            className={buttonClasses({ variant: "ghost" })}
          >
            Cancelar
          </Link>
          <Button onClick={salvar} disabled={salvando}>
            {salvando
              ? "Salvando…"
              : snippet
                ? "Salvar alterações"
                : "Criar snippet"}
          </Button>
        </div>
      </div>

      {erro ? (
        <p role="alert" className="text-sm text-danger">
          {erro}
        </p>
      ) : null}

      <ConfirmDialog
        open={removendo !== null}
        title="Remover arquivo?"
        description="O texto deste arquivo será descartado quando você salvar o snippet."
        confirmLabel="Remover"
        onConfirm={() => removendo && confirmarRemocao(removendo.key)}
        onClose={() => setRemovendo(null)}
      />
    </div>
  );
}
