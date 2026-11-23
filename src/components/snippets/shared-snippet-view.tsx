"use client";

import { Clock, LockKeyhole, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import {
  decryptShare,
  keyFromHash,
  type SharedSnippetPayload,
} from "@/lib/share-payload";
import { FileCard } from "./file-card";

type Estado =
  | { status: "abrindo" }
  | { status: "erro"; mensagem: string }
  | { status: "ok"; snippet: SharedSnippetPayload };

/**
 * Abre o snippet de um link público. O texto chega cifrado do servidor e é
 * aberto aqui, no navegador, com a chave do fragmento da URL (#k=...), que
 * nunca é enviada ao servidor.
 */
export function SharedSnippetView({
  blob,
  expiryText,
}: {
  blob: string;
  /** Ex.: "Expira em 3 dias" (calculado no servidor). */
  expiryText: string;
}) {
  const [estado, setEstado] = useState<Estado>({ status: "abrindo" });

  useEffect(() => {
    let cancelado = false;
    const abrir = () => {
      decryptShare(blob, keyFromHash(window.location.hash)).then(
        (snippet) => !cancelado && setEstado({ status: "ok", snippet }),
        (erro: unknown) =>
          !cancelado &&
          setEstado({
            status: "erro",
            mensagem:
              erro instanceof Error ? erro.message : "Não foi possível abrir.",
          }),
      );
    };
    if (!globalThis.crypto?.subtle) {
      setEstado({
        status: "erro",
        mensagem:
          "Este navegador não permite abrir o link aqui. Use uma conexão segura (https).",
      });
      return;
    }
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => {
      cancelado = true;
      window.removeEventListener("hashchange", abrir);
    };
  }, [blob]);

  if (estado.status === "abrindo") {
    return (
      <div className="flex animate-pulse flex-col gap-4">
        <div className="h-10 w-72 rounded-xl bg-surface-muted" />
        <div className="h-80 rounded-2xl border border-border bg-surface" />
      </div>
    );
  }

  if (estado.status === "erro") {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border-strong px-6 py-16 text-center"
      >
        <TriangleAlert className="size-8 text-danger" strokeWidth={1.5} />
        <p className="font-medium">Não foi possível abrir o snippet</p>
        <p className="max-w-md text-sm text-muted-foreground">
          {estado.mensagem} Peça o link completo a quem compartilhou.
        </p>
      </div>
    );
  }

  const { snippet } = estado;
  return (
    <div className="flex flex-col gap-6">
      <header className="min-w-0">
        <p className="text-xs font-medium tracking-[0.12em] text-accent-text uppercase">
          Snippet compartilhado
        </p>
        <h1
          className="mt-1 truncate text-3xl font-semibold tracking-tight sm:text-4xl"
          title={snippet.description ?? snippet.files[0]?.filename}
        >
          {snippet.description ?? snippet.files[0]?.filename ?? "Snippet"}
        </h1>
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="size-4 shrink-0" />
          {expiryText}
          <span aria-hidden>·</span>
          <LockKeyhole className="size-4 shrink-0" />
          Aberto com a chave do link
        </p>
      </header>
      {snippet.files.map((arquivo, i) => (
        <FileCard
          // biome-ignore lint/suspicious/noArrayIndexKey: arquivos não têm id aqui e a ordem é fixa.
          key={i}
          filename={arquivo.filename}
          content={arquivo.content}
        />
      ))}
    </div>
  );
}
