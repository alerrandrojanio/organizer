"use client";

import { Clock, Pencil, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatLongDate } from "@/lib/dates";
import { ROUTES } from "@/lib/routes";
import type { SnippetDetail, SnippetShareItem } from "@/lib/types";
import { deleteSnippet } from "@/server/actions/snippets";
import { FileCard } from "./file-card";
import { ShareDialog } from "./share-dialog";

/** Snippet salvo: arquivos numerados, cada um com seu botão de copiar. */
export function SnippetView({
  snippet,
  expiryText,
  shares,
}: {
  snippet: SnippetDetail;
  /** Ex.: "Expira em 3 dias" (calculado no servidor). */
  expiryText: string;
  /** Links compartilhados ativos deste snippet. */
  shares: SnippetShareItem[];
}) {
  const router = useRouter();
  const [compartilhando, setCompartilhando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [pendente, startTransition] = useTransition();

  function excluir() {
    startTransition(async () => {
      const r = await deleteSnippet({ id: snippet.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Snippet excluído.");
      router.push(ROUTES.snippets);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Clock className="size-4 shrink-0" />
          <span className="truncate">
            Criado em {formatLongDate(snippet.createdDay)} · {expiryText}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCompartilhando(true)}
          >
            <Share2 className="size-4" />
            Compartilhar
            {shares.length > 0 ? (
              <span className="rounded-full bg-accent-soft px-1.5 text-xs text-accent-text">
                {shares.length}
              </span>
            ) : null}
          </Button>
          <Link
            href={`${ROUTES.snippets}/${snippet.id}/edit`}
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            <Pencil className="size-4" />
            Editar
          </Link>
          <Button
            variant="danger-ghost"
            size="sm"
            onClick={() => setExcluindo(true)}
          >
            <Trash2 className="size-4" />
            Excluir
          </Button>
        </div>
      </div>

      {snippet.files.map((arquivo) => (
        <FileCard
          key={arquivo.id}
          filename={arquivo.filename}
          content={arquivo.content}
        />
      ))}

      <ShareDialog
        open={compartilhando}
        onClose={() => setCompartilhando(false)}
        snippetId={snippet.id}
        shares={shares}
      />

      <ConfirmDialog
        open={excluindo}
        title="Excluir snippet?"
        description="O snippet e todos os arquivos dele serão apagados de vez. Não dá para desfazer."
        pending={pendente}
        onConfirm={excluir}
        onClose={() => setExcluindo(false)}
      />
    </div>
  );
}
