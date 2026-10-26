import {
  IMAGE_MAX_DIMENSION,
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
} from "./image-file";

/**
 * Redução de imagens no navegador antes do envio: prints de tela costumam ter
 * vários MB em PNG; como WebP de até 1600 px ficam com algumas centenas de KB.
 * Só roda no cliente (usa canvas).
 */

export type PreparedImage = {
  blob: Blob;
  width: number;
  height: number;
};

const QUALIDADES = [0.82, 0.7, 0.55];

function canvasParaBlob(
  canvas: HTMLCanvasElement,
  tipo: string,
  qualidade: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, tipo, qualidade));
}

/** Arquivos de imagem de um colar/arrastar (ignora o resto). */
export function imageFilesFrom(dados: DataTransfer | null): File[] {
  if (!dados) return [];
  return Array.from(dados.files).filter((f) =>
    (IMAGE_MIME_TYPES as readonly string[]).includes(f.type),
  );
}

export async function prepareImage(arquivo: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(
    1,
    IMAGE_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * escala));
  const height = Math.max(1, Math.round(bitmap.height * escala));

  // GIF pequeno fica como está (preserva a animação).
  if (
    arquivo.type === "image/gif" &&
    escala === 1 &&
    arquivo.size <= MAX_IMAGE_BYTES
  ) {
    bitmap.close();
    return { blob: arquivo, width, height };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const qualidade of QUALIDADES) {
    let blob = await canvasParaBlob(canvas, "image/webp", qualidade);
    // Navegador sem WebP no canvas devolve PNG: usa JPEG no lugar.
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasParaBlob(canvas, "image/jpeg", qualidade);
    }
    if (blob && blob.size <= MAX_IMAGE_BYTES) return { blob, width, height };
  }
  throw new Error(
    "A imagem continua grande demais mesmo reduzida. Tente um recorte menor.",
  );
}
