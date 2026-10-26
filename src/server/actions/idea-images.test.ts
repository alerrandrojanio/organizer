import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPrismaMock } from "./test-utils";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: undefined as unknown as ReturnType<typeof createPrismaMock>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => mocks.prisma }));

const { addIdeaImages, captureIdeaWithImages, deleteIdeaImage } = await import(
  "./ideas"
);
const { GET } = await import("@/app/api/ideas/images/[id]/route");
const { signedIdeaImageUrl } = await import("@/server/image-urls");

// WebP real de 37×21 px.
const WEBP = Buffer.from(
  "UklGRkYAAABXRUJQVlA4IDoAAAAwAwCdASolABUAPm02l0ikIyIhJWgAgA2JZwB2AABX74bgAP7guX//sWctgXj//+Zo+832W9DgAAAA",
  "base64",
);
const imagem = (bytes: Uint8Array = WEBP, nome = "print.webp") =>
  new File([new Uint8Array(bytes)], nome, { type: "image/webp" });

function formulario(campos: Record<string, string>, arquivos: File[]) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.append(k, v);
  for (const a of arquivos) fd.append("images", a);
  return fd;
}

process.env.IMAGE_URL_SECRET = "segredo-de-teste";

beforeEach(() => {
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
  mocks.prisma.idea.create.mockResolvedValue({ id: "i1" });
});

describe("captureIdeaWithImages", () => {
  it("salva a ideia com a imagem conferida pelos bytes", async () => {
    const r = await captureIdeaWithImages(
      formulario({ text: "Layout novo da home #site" }, [imagem()]),
    );
    expect(r).toEqual({ ok: true, data: { id: "i1" } });
    const { data } = mocks.prisma.idea.create.mock.calls[0][0];
    expect(data).toMatchObject({
      userId: "user_a",
      title: "Layout novo da home",
      tags: ["site"],
    });
    const [img] = data.images.create;
    expect(img).toMatchObject({
      userId: "user_a",
      mimeType: "image/webp",
      width: 37,
      height: 21,
      size: WEBP.length,
      position: 0,
    });
  });

  it("só imagem, sem texto, ganha um título padrão", async () => {
    await captureIdeaWithImages(formulario({ text: "" }, [imagem()]));
    expect(mocks.prisma.idea.create.mock.calls[0][0].data.title).toBe(
      "Imagem sem descrição",
    );
  });

  it("recusa arquivo que não é imagem, mesmo com nome e tipo de imagem", async () => {
    const falso = imagem(
      new TextEncoder().encode("<html>oi</html>"),
      "print.png",
    );
    const r = await captureIdeaWithImages(formulario({ text: "x" }, [falso]));
    expect(r).toEqual({
      ok: false,
      error: "Formato de imagem não suportado. Use PNG, JPEG, WebP ou GIF.",
    });
    expect(mocks.prisma.idea.create).not.toHaveBeenCalled();
  });

  it("recusa mais de 4 imagens e envio vazio", async () => {
    const cinco = Array.from({ length: 5 }, () => imagem());
    expect(
      await captureIdeaWithImages(formulario({ text: "x" }, cinco)),
    ).toEqual({
      ok: false,
      error: "Anexe no máximo 4 imagens por ideia.",
    });
    expect(await captureIdeaWithImages(formulario({ text: " " }, []))).toEqual({
      ok: false,
      error: "Escreva, dite ou cole uma imagem.",
    });
  });
});

describe("addIdeaImages / deleteIdeaImage", () => {
  it("respeita o limite somando as imagens que a ideia já tem", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue({
      id: "i1",
      _count: { images: 3 },
    });
    const r = await addIdeaImages(
      formulario({ ideaId: "i1" }, [imagem(), imagem()]),
    );
    expect(r).toEqual({
      ok: false,
      error: "Cada ideia pode ter no máximo 4 imagens.",
    });
  });

  it("não anexa em ideia de outra conta", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue(null);
    const r = await addIdeaImages(formulario({ ideaId: "i_de_b" }, [imagem()]));
    expect(r).toEqual({ ok: false, error: "Ideia não encontrada." });
    expect(mocks.prisma.idea.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "i_de_b", userId: "user_a" } }),
    );
  });

  it("anexa no fim da ordem atual", async () => {
    mocks.prisma.idea.findFirst.mockResolvedValue({
      id: "i1",
      _count: { images: 1 },
    });
    mocks.prisma.ideaImage.aggregate.mockResolvedValue({
      _max: { position: 0 },
    });
    mocks.prisma.ideaImage.create.mockResolvedValue({ id: "img2" });
    const r = await addIdeaImages(formulario({ ideaId: "i1" }, [imagem()]));
    expect(r).toEqual({ ok: true, data: { ids: ["img2"] } });
    expect(mocks.prisma.ideaImage.create.mock.calls[0][0].data).toMatchObject({
      userId: "user_a",
      ideaId: "i1",
      position: 1,
    });
  });

  it("remover filtra por userId", async () => {
    mocks.prisma.ideaImage.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteIdeaImage({ id: "img_de_b" })).toEqual({
      ok: false,
      error: "Imagem não encontrada.",
    });
    expect(mocks.prisma.ideaImage.deleteMany).toHaveBeenCalledWith({
      where: { id: "img_de_b", userId: "user_a" },
    });
  });
});

describe("GET /api/ideas/images/[id] (URL assinada)", () => {
  const pedir = (caminho: string, id: string) =>
    GET(new Request(`http://x${caminho}`), {
      params: Promise.resolve({ id }),
    });

  it("entrega a imagem pela URL assinada, sem depender da sessão", async () => {
    mocks.prisma.ideaImage.findFirst.mockResolvedValue({
      mimeType: "image/webp",
      data: new Uint8Array(WEBP),
    });
    // Mesmo com o token do Clerk vencido, a imagem carrega.
    mocks.auth.mockResolvedValue({ userId: null });
    const res = await pedir(signedIdeaImageUrl("img1"), "img1");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("Cache-Control")).toContain("private");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(
      new Uint8Array(WEBP),
    );
  });

  it("sem assinatura, assinatura de outra imagem ou vencida: 403", async () => {
    expect((await pedir("/api/ideas/images/img1", "img1")).status).toBe(403);
    const deOutra = signedIdeaImageUrl("img2").replace("img2", "img1");
    expect((await pedir(deOutra, "img1")).status).toBe(403);
    const vencida = signedIdeaImageUrl("img1", Date.now() - 30 * 86_400_000);
    expect((await pedir(vencida, "img1")).status).toBe(403);
    expect(mocks.prisma.ideaImage.findFirst).not.toHaveBeenCalled();
  });

  it("assinatura válida de imagem que não existe mais: 404", async () => {
    mocks.prisma.ideaImage.findFirst.mockResolvedValue(null);
    expect((await pedir(signedIdeaImageUrl("apagada"), "apagada")).status).toBe(
      404,
    );
  });
});
