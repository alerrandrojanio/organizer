"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { imageFilesFrom, prepareImage } from "@/lib/image-compress";
import { MAX_IMAGES_PER_IDEA } from "@/lib/image-file";
import type { IdeaImageRef } from "@/lib/types";
import { addIdeaImages, deleteIdeaImage } from "@/server/actions/ideas";
import { imageSrc } from "./idea-images";

/**
 * Imagens no modal de edição: remover (com confirmação) e acrescentar pelo
 * botão ou colando um print. Cada mudança é salva na hora.
 */
export function IdeaImagesEditor({
  ideaId,
  images: iniciais,
}: {
  ideaId: string;
  images: IdeaImageRef[];
}) {
  const [imagens, setImagens] = useState(iniciais);
  const [removendo, setRemovendo] = useState<IdeaImageRef | null>(null);
  const [pendente, startTransition] = useTransition();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const vagas = MAX_IMAGES_PER_IDEA - imagens.length;

  const acrescentar = (arquivos: File[]) => {
    if (arquivos.length === 0) return;
    if (vagas <= 0) {
      toast.error(
        `Cada ideia pode ter no máximo ${MAX_IMAGES_PER_IDEA} imagens.`,
      );
      return;
    }
    startTransition(async () => {
      try {
        const preparadas = await Promise.all(
          arquivos.slice(0, vagas).map(prepareImage),
        );
        const formData = new FormData();
        formData.append("ideaId", ideaId);
        preparadas.forEach((p, i) => {
          formData.append("images", p.blob, `imagem-${i + 1}`);
        });
        const r = await addIdeaImages(formData);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        setImagens((atual) => [
          ...atual,
          ...r.data.ids.map((id, i) => ({
            id,
            width: preparadas[i].width,
            height: preparadas[i].height,
            src: URL.createObjectURL(preparadas[i].blob),
          })),
        ]);
        toast.success(
          r.data.ids.length === 1 ? "Imagem anexada." : "Imagens anexadas.",
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível anexar a imagem.",
        );
      }
    });
  };

  const remover = () => {
    if (!removendo) return;
    const alvo = removendo;
    startTransition(async () => {
      const r = await deleteIdeaImage({ id: alvo.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setImagens((atual) => atual.filter((i) => i.id !== alvo.id));
      setRemovendo(null);
      toast.success("Imagem removida.");
    });
  };

  return (
    <div
      onPaste={(e) => {
        const arquivos = imageFilesFrom(e.clipboardData);
        if (arquivos.length === 0) return;
        e.preventDefault();
        acrescentar(arquivos);
      }}
      className="flex flex-col gap-2"
    >
      <p className="text-xs font-medium text-muted-foreground">
        Imagens ({imagens.length}/{MAX_IMAGES_PER_IDEA})
      </p>
      <div className="flex flex-wrap gap-2">
        {imagens.map((img, i) => (
          <div key={img.id} className="relative">
            {/* biome-ignore lint/performance/noImgElement: imagem privada servida por rota autenticada. */}
            <img
              src={imageSrc(img)}
              alt={`Imagem ${i + 1} da ideia`}
              className="size-20 rounded-lg border border-border object-cover"
            />
            <button
              type="button"
              onClick={() => setRemovendo(img)}
              disabled={pendente}
              aria-label={`Remover imagem ${i + 1}`}
              className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-foreground text-background shadow"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {vagas > 0 ? (
          <Button
            variant="outline"
            className="size-20 flex-col gap-1 text-xs"
            onClick={() => arquivoRef.current?.click()}
            disabled={pendente}
          >
            <ImagePlus className="size-5" />
            {pendente ? "Enviando…" : "Anexar"}
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Dica: com o modal aberto, cole um print com Ctrl+V.
      </p>
      <input
        ref={arquivoRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          acrescentar(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <ConfirmDialog
        open={removendo !== null}
        title="Remover imagem?"
        description="A imagem sai da ideia e é apagada. Não dá para desfazer."
        confirmLabel="Remover"
        pending={pendente}
        onConfirm={remover}
        onClose={() => setRemovendo(null)}
      />
    </div>
  );
}
