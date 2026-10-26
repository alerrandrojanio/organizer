"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { prepareImage } from "@/lib/image-compress";
import { MAX_IMAGES_PER_IDEA } from "@/lib/image-file";

export type PendingImage = {
  key: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
};

/**
 * Imagens anexadas antes do envio: reduz cada uma no navegador, guarda uma
 * URL local para a prévia e limpa essas URLs ao remover ou desmontar.
 */
export function useImageAttachments(limite = MAX_IMAGES_PER_IDEA) {
  const [imagens, setImagens] = useState<PendingImage[]>([]);
  const [preparando, setPreparando] = useState(false);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const todas = urls.current;
    return () => {
      for (const u of todas) URL.revokeObjectURL(u);
    };
  }, []);

  const adicionar = useCallback(
    async (arquivos: File[]) => {
      if (arquivos.length === 0) return;
      const vagas = limite - imagens.length;
      if (vagas <= 0) {
        toast.error(`Cada ideia pode ter no máximo ${limite} imagens.`);
        return;
      }
      if (arquivos.length > vagas) {
        toast.info(
          `Só cabem mais ${vagas} ${vagas === 1 ? "imagem" : "imagens"} nesta ideia.`,
        );
      }
      setPreparando(true);
      try {
        const novas: PendingImage[] = [];
        for (const arquivo of arquivos.slice(0, vagas)) {
          const p = await prepareImage(arquivo);
          const url = URL.createObjectURL(p.blob);
          urls.current.add(url);
          novas.push({ key: crypto.randomUUID(), url, ...p });
        }
        setImagens((atual) => [...atual, ...novas]);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível ler a imagem.",
        );
      } finally {
        setPreparando(false);
      }
    },
    [imagens.length, limite],
  );

  const remover = useCallback((key: string) => {
    setImagens((atual) => {
      const alvo = atual.find((i) => i.key === key);
      if (alvo) {
        URL.revokeObjectURL(alvo.url);
        urls.current.delete(alvo.url);
      }
      return atual.filter((i) => i.key !== key);
    });
  }, []);

  /** Esvazia sem revogar as URLs (elas seguem na ideia otimista até recarregar). */
  const limpar = useCallback(() => setImagens([]), []);

  /** Coloca as imagens no FormData, no campo "images". */
  const anexarEm = useCallback(
    (formData: FormData) => {
      imagens.forEach((img, i) => {
        const extensao = img.blob.type.split("/")[1] ?? "img";
        formData.append("images", img.blob, `imagem-${i + 1}.${extensao}`);
      });
    },
    [imagens],
  );

  return {
    imagens,
    preparando,
    adicionar,
    remover,
    limpar,
    anexarEm,
    setImagens,
  };
}
