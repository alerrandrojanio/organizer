"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import type { IdeaImageRef } from "@/lib/types";
import { cn } from "@/lib/utils";

export const imageSrc = (img: IdeaImageRef) => img.src;

/**
 * Imagens de uma ideia. Na grade, uma capa de altura fixa (com "+N" quando há
 * mais), para os cards terem o mesmo tamanho; na lista, miniaturas. Clicar
 * abre a imagem inteira, com setas para passar entre elas.
 */
export function IdeaImages({
  images,
  layout,
  title,
}: {
  images: IdeaImageRef[];
  layout: "grid" | "list";
  title: string;
}) {
  const [aberta, setAberta] = useState<number | null>(null);
  if (images.length === 0) return null;

  const [capa] = images;
  const total = images.length;
  const atual = aberta === null ? null : images[aberta];
  const ir = (passo: number) =>
    setAberta((i) => (i === null ? i : (i + passo + total) % total));

  return (
    <>
      {layout === "grid" ? (
        <button
          type="button"
          onClick={() => setAberta(0)}
          aria-label={`Ampliar ${total === 1 ? "a imagem" : `as ${total} imagens`} de “${title}”`}
          className="relative block h-40 shrink-0 overflow-hidden rounded-xl border border-border bg-surface-muted"
        >
          {/* biome-ignore lint/performance/noImgElement: imagem privada servida por URL assinada; o otimizador do Next não tem acesso a ela. */}
          <img
            src={imageSrc(capa)}
            alt={`Imagem de “${title}”`}
            loading="lazy"
            className="size-full object-cover"
          />
          {total > 1 ? (
            <span className="absolute right-2 bottom-2 rounded-full bg-foreground/80 px-2 py-0.5 text-xs font-semibold text-background tabular-nums">
              +{total - 1}
            </span>
          ) : null}
        </button>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setAberta(i)}
              aria-label={`Ampliar imagem ${i + 1} de “${title}”`}
              className="size-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted"
            >
              {/* biome-ignore lint/performance/noImgElement: imagem privada servida por URL assinada. */}
              <img
                src={imageSrc(img)}
                alt={`Imagem ${i + 1} de “${title}”`}
                loading="lazy"
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      <Modal
        open={atual !== null}
        onClose={() => setAberta(null)}
        title={
          total > 1 && aberta !== null
            ? `${title} · ${aberta + 1}/${total}`
            : title
        }
        size="lg"
      >
        {atual ? (
          <div className="flex flex-col gap-3">
            <div className="relative">
              {/* biome-ignore lint/performance/noImgElement: imagem privada servida por URL assinada. */}
              <img
                src={imageSrc(atual)}
                alt={`Imagem de “${title}”`}
                width={atual.width}
                height={atual.height}
                className="mx-auto max-h-[65dvh] w-auto max-w-full rounded-lg object-contain"
              />
              {total > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => ir(-1)}
                    aria-label="Imagem anterior"
                    className="absolute top-1/2 left-1 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-surface/90 shadow"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => ir(1)}
                    aria-label="Próxima imagem"
                    className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-surface/90 shadow"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              ) : null}
            </div>
            {total > 1 ? (
              <div className="flex flex-wrap justify-center gap-1.5">
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setAberta(i)}
                    aria-label={`Ver imagem ${i + 1}`}
                    aria-current={i === aberta ? "true" : undefined}
                    className={cn(
                      "size-12 overflow-hidden rounded-lg border-2",
                      i === aberta
                        ? "border-accent"
                        : "border-transparent opacity-70",
                    )}
                  >
                    {/* biome-ignore lint/performance/noImgElement: imagem privada servida por URL assinada. */}
                    <img
                      src={imageSrc(img)}
                      alt=""
                      className="size-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}

/** Miniaturas de imagens ainda não enviadas (captura e edição), com remover. */
export function PendingImages({
  images,
  onRemove,
  className,
}: {
  images: { key: string; url: string }[];
  onRemove: (key: string) => void;
  className?: string;
}) {
  if (images.length === 0) return null;
  return (
    <ul
      className={cn("flex flex-wrap gap-2", className)}
      aria-label="Imagens anexadas"
    >
      {images.map((img, i) => (
        <li key={img.key} className="relative">
          {/* biome-ignore lint/performance/noImgElement: prévia local (URL do navegador), antes do envio. */}
          <img
            src={img.url}
            alt={`Imagem anexada ${i + 1}`}
            className="size-16 rounded-lg border border-border object-cover"
          />
          <button
            type="button"
            onClick={() => onRemove(img.key)}
            aria-label={`Remover imagem anexada ${i + 1}`}
            className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background shadow"
          >
            <X className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
