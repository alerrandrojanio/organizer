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

const { createSnippet, deleteSnippet, updateSnippet } = await import(
  "./snippets"
);
const { decryptText } = await import("@/server/snippet-crypto");

const arquivo = { filename: "app.ts", content: "const a = 1;\n  indentado" };

beforeEach(() => {
  process.env.SNIPPET_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
});

describe("createSnippet", () => {
  it("grava tudo criptografado e preserva o texto exato", async () => {
    mocks.prisma.snippet.create.mockResolvedValue({ id: "s1" });

    const r = await createSnippet({
      description: "  Meu trecho ",
      expiry: "1w",
      files: [arquivo, { filename: "", content: "outro" }],
    });

    expect(r).toEqual({ ok: true, data: { id: "s1" } });
    const { data } = mocks.prisma.snippet.create.mock.calls[0][0];
    expect(data.userId).toBe("user_a");
    expect(decryptText(data.description, "user_a")).toBe("Meu trecho");
    const [f1, f2] = data.files.create;
    expect(decryptText(f1.content, "user_a")).toBe(arquivo.content);
    expect(decryptText(f1.filename, "user_a")).toBe("app.ts");
    expect(decryptText(f2.filename, "user_a")).toBe("arquivo-2.txt");
    expect(f2.position).toBe(1);
    expect(f1.content.length).toBeGreaterThan(0);
    // Nada em claro no que vai para o banco.
    expect(JSON.stringify(data)).not.toContain("indentado");
    // 1 semana a partir de agora.
    const dias = (data.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(6.99);
    expect(dias).toBeLessThan(7.01);
  });

  it("indeterminado não define validade", async () => {
    mocks.prisma.snippet.create.mockResolvedValue({ id: "s1" });
    await createSnippet({ expiry: "never", files: [arquivo] });
    const { data } = mocks.prisma.snippet.create.mock.calls[0][0];
    expect(data.expiresAt).toBeNull();
    expect(data.description).toBeNull();
  });

  it("recusa snippet sem arquivo, arquivo vazio e validade inválida", async () => {
    expect(await createSnippet({ expiry: "1d", files: [] })).toEqual({
      ok: false,
      error: "Adicione ao menos um arquivo.",
    });
    expect(
      await createSnippet({
        expiry: "1d",
        files: [{ filename: "a", content: "  \n " }],
      }),
    ).toEqual({ ok: false, error: "Escreva o conteúdo de cada arquivo." });
    const r = await createSnippet({
      // biome-ignore lint/suspicious/noExplicitAny: entrada inválida de propósito
      expiry: "2d" as any,
      files: [arquivo],
    });
    expect(r.ok).toBe(false);
    expect(mocks.prisma.snippet.create).not.toHaveBeenCalled();
  });

  it("recusa nome de arquivo com barra", async () => {
    const r = await createSnippet({
      expiry: "1d",
      files: [{ filename: "../x", content: "a" }],
    });
    expect(r.ok).toBe(false);
  });

  it("exige sessão", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    await expect(
      createSnippet({ expiry: "1d", files: [arquivo] }),
    ).rejects.toThrow("Sessão expirada");
  });
});

describe("updateSnippet", () => {
  it("filtra pelo userId e mantém a validade com 'keep'", async () => {
    mocks.prisma.snippet.updateMany.mockResolvedValue({ count: 1 });
    mocks.prisma.snippetFile.deleteMany.mockResolvedValue({ count: 1 });
    mocks.prisma.snippetFile.createMany.mockResolvedValue({ count: 1 });

    const r = await updateSnippet({
      id: "s1",
      expiry: "keep",
      files: [arquivo],
    });

    expect(r.ok).toBe(true);
    const { where, data } = mocks.prisma.snippet.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: "s1", userId: "user_a" });
    expect("expiresAt" in data).toBe(false);
    expect(mocks.prisma.snippetFile.deleteMany).toHaveBeenCalledWith({
      where: { snippetId: "s1", userId: "user_a" },
    });
  });

  it("não mexe nos arquivos de snippet de outra conta", async () => {
    mocks.prisma.snippet.updateMany.mockResolvedValue({ count: 0 });
    const r = await updateSnippet({ id: "s1", expiry: "1d", files: [arquivo] });
    expect(r).toEqual({ ok: false, error: "Snippet não encontrado." });
    expect(mocks.prisma.snippetFile.deleteMany).not.toHaveBeenCalled();
  });
});

describe("deleteSnippet", () => {
  it("exclui só do próprio usuário", async () => {
    mocks.prisma.snippet.deleteMany.mockResolvedValue({ count: 1 });
    expect((await deleteSnippet({ id: "s1" })).ok).toBe(true);
    expect(mocks.prisma.snippet.deleteMany).toHaveBeenCalledWith({
      where: { id: "s1", userId: "user_a" },
    });
  });

  it("avisa quando não encontra", async () => {
    mocks.prisma.snippet.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteSnippet({ id: "x" })).toEqual({
      ok: false,
      error: "Snippet não encontrado.",
    });
  });
});
