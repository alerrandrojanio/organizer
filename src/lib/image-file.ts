/**
 * Imagens das ideias: tipo e dimensões lidos dos próprios bytes do arquivo.
 * O servidor usa isto para não confiar no `type` que o navegador declara.
 */

export const MAX_IMAGES_PER_IDEA = 4;
/** Tamanho máximo de cada imagem já reduzida pelo navegador. */
export const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
/** Maior lado da imagem depois de reduzida no navegador. */
export const IMAGE_MAX_DIMENSION = 1600;

export const IMAGE_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
  "image/gif",
] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

export type ImageInfo = {
  mimeType: ImageMimeType;
  width: number;
  height: number;
};

const ascii = (b: Uint8Array, inicio: number, fim: number) =>
  String.fromCharCode(...b.subarray(inicio, fim));

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) =>
  b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) =>
  ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);

/** Lê tipo, largura e altura; null se não for uma imagem suportada. */
export function readImageInfo(b: Uint8Array): ImageInfo | null {
  // PNG: assinatura de 8 bytes, depois o bloco IHDR com largura e altura.
  if (
    b.length >= 24 &&
    b[0] === 0x89 &&
    ascii(b, 1, 4) === "PNG" &&
    ascii(b, 12, 16) === "IHDR"
  ) {
    return { mimeType: "image/png", width: u32be(b, 16), height: u32be(b, 20) };
  }

  // GIF: "GIF87a"/"GIF89a" e as dimensões logo depois.
  if (b.length >= 10 && /^GIF8[79]a$/.test(ascii(b, 0, 6))) {
    return { mimeType: "image/gif", width: u16le(b, 6), height: u16le(b, 8) };
  }

  // WebP: contêiner RIFF; dimensões dependem do formato interno.
  if (
    b.length >= 30 &&
    ascii(b, 0, 4) === "RIFF" &&
    ascii(b, 8, 12) === "WEBP"
  ) {
    const formato = ascii(b, 12, 16);
    if (formato === "VP8X") {
      return {
        mimeType: "image/webp",
        width: u24le(b, 24) + 1,
        height: u24le(b, 27) + 1,
      };
    }
    if (formato === "VP8 ") {
      return {
        mimeType: "image/webp",
        width: u16le(b, 26) & 0x3fff,
        height: u16le(b, 28) & 0x3fff,
      };
    }
    if (formato === "VP8L" && b[20] === 0x2f) {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return {
        mimeType: "image/webp",
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    return null;
  }

  // JPEG: percorre os marcadores até o SOF, que traz altura e largura.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marcador = b[i + 1];
      const tamanho = u16be(b, i + 2);
      const ehSOF =
        marcador >= 0xc0 &&
        marcador <= 0xcf &&
        marcador !== 0xc4 &&
        marcador !== 0xc8 &&
        marcador !== 0xcc;
      if (ehSOF) {
        return {
          mimeType: "image/jpeg",
          height: u16be(b, i + 5),
          width: u16be(b, i + 7),
        };
      }
      i += 2 + tamanho;
    }
    return null;
  }

  return null;
}

/** Problema com a imagem, em pt-BR, ou null se estiver tudo certo. */
export function validateImage(
  b: Uint8Array,
): { ok: true; info: ImageInfo } | { ok: false; error: string } {
  if (b.length === 0) return { ok: false, error: "A imagem está vazia." };
  if (b.length > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Imagem grande demais (máximo de 1,5 MB depois de reduzida).",
    };
  }
  const info = readImageInfo(b);
  if (!info || info.width === 0 || info.height === 0) {
    return {
      ok: false,
      error: "Formato de imagem não suportado. Use PNG, JPEG, WebP ou GIF.",
    };
  }
  return { ok: true, info };
}
