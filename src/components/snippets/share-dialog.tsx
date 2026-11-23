"use client";

import { Check, Copy, Link2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, inputClasses } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useServerState } from "@/hooks/use-server-state";
import { copyText } from "@/lib/clipboard";
import { ROUTES } from "@/lib/routes";
import {
  expiryLabel,
  SHARE_EXPIRIES,
  SHARE_EXPIRY_LABELS,
  type ShareExpiry,
} from "@/lib/snippets";
import type { SnippetShareItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  createSnippetShare,
  revokeSnippetShare,
} from "@/server/actions/snippet-shares";

/** A chave vai depois do "#": o navegador não a envia ao servidor. */
export function shareUrl(link: Pick<SnippetShareItem, "token" | "key">) {
  return `${window.location.origin}${ROUTES.share}/${link.token}#k=${link.key}`;
}

/**
 * Links secretos do snippet: qualquer pessoa com o link abre sem login. O
 * texto fica cifrado com uma chave que só existe no próprio link.
 */
export function ShareDialog({
  open,
  onClose,
  snippetId,
  shares,
}: {
  open: boolean;
  onClose: () => void;
  snippetId: string;
  shares: SnippetShareItem[];
}) {
  const [links, setLinks] = useServerState(shares);
  const [validade, setValidade] = useState<ShareExpiry>("snippet");
  const [copiado, setCopiado] = useState<string | null>(null);
  const [revogando, setRevogando] = useState<SnippetShareItem | null>(null);
  const [pendente, startTransition] = useTransition();

  async function copiar(link: SnippetShareItem) {
    if (await copyText(shareUrl(link))) {
      setCopiado(link.id);
      toast.success("Link copiado.");
      setTimeout(() => setCopiado((a) => (a === link.id ? null : a)), 2000);
    } else {
      toast.error("Não foi possível copiar. Selecione o link e copie à mão.");
    }
  }

  function criar() {
    startTransition(async () => {
      const r = await createSnippetShare({ snippetId, expiry: validade });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const novo: SnippetShareItem = r.data;
      setLinks((atuais) => [novo, ...atuais]);
      await copiar(novo);
    });
  }

  function revogar(link: SnippetShareItem) {
    startTransition(async () => {
      const r = await revokeSnippetShare({ id: link.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setLinks((atuais) => atuais.filter((l) => l.id !== link.id));
      setRevogando(null);
      toast.success("Link revogado: ele não abre mais.");
    });
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="lg"
        title="Compartilhar snippet"
        description="Quem tiver o link abre o snippet sem entrar na conta."
      >
        <div className="flex flex-col gap-5">
          <p className="rounded-xl bg-surface-muted p-3 text-xs text-muted-foreground">
            O link mostra uma cópia do snippet de agora. O texto fica cifrado e
            só abre com a chave que está no próprio link (depois do #), que o
            navegador não envia ao servidor. Se você editar o snippet depois,
            crie outro link. Quem receber o link pode repassá-lo: revogue para
            cortar o acesso.
          </p>

          <div className="flex flex-wrap items-end gap-3">
            <Field
              label="O link deixa de funcionar"
              htmlFor="share-expiry"
              className="min-w-48 flex-1"
            >
              <select
                id="share-expiry"
                value={validade}
                onChange={(e) => setValidade(e.target.value as ShareExpiry)}
                className={cn(inputClasses)}
              >
                {SHARE_EXPIRIES.map((v) => (
                  <option key={v} value={v}>
                    {SHARE_EXPIRY_LABELS[v]}
                    {v !== "snippet" && v !== "never"
                      ? " a partir de agora"
                      : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Button onClick={criar} disabled={pendente}>
              <Link2 className="size-4" />
              {pendente ? "Criando…" : "Criar link"}
            </Button>
          </div>

          {links.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {links.map((link) => (
                <li
                  key={link.id}
                  className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3"
                >
                  <input
                    readOnly
                    value={shareUrl(link)}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Link do snippet"
                    className={cn(inputClasses, "font-mono text-xs")}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {link.expiresAt
                        ? expiryLabel(link.expiresAt)
                        : "Sem expiração"}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copiar(link)}
                      >
                        {copiado === link.id ? (
                          <Check className="size-4 text-success" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                        {copiado === link.id ? "Copiado" : "Copiar link"}
                      </Button>
                      <Button
                        variant="danger-ghost"
                        size="sm"
                        onClick={() => setRevogando(link)}
                      >
                        <Trash2 className="size-4" />
                        Revogar
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum link ativo ainda.
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={revogando !== null}
        title="Revogar link?"
        description="Quem tiver esse link deixa de conseguir abrir o snippet. Não dá para reativar o mesmo link."
        confirmLabel="Revogar"
        pending={pendente}
        onConfirm={() => revogando && revogar(revogando)}
        onClose={() => setRevogando(null)}
      />
    </>
  );
}
