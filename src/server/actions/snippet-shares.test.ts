import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptShare } from "@/lib/share-payload";
import { createPrismaMock } from "./test-utils";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: undefined as unknown as ReturnType<typeof createPrismaMock>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => mocks.prisma }));

const { createSnippetShare, revokeSnippetShare } = await import(
  "./snippet-shares"
);
const { encryptText, decryptText } = await import("@/server/snippet-crypto");

function snippetNoBanco(expiresAt: Date | null = null) {
  return {
    id: "s1",
    userId: "user_a",
    description: encryptText("Carga", "user_a"),
    expiresAt,
    files: [
      {
        filename: encryptText("a.cs", "user_a"),
        content: encryptText("class A {\n  int x;\n}", "user_a"),
      },
    ],
  };
}

beforeEach(() => {
  process.env.SNIPPET_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString("base64");
  mocks.prisma = createPrismaMock();
  mocks.auth.mockResolvedValue({ userId: "user_a" });
});

describe("createSnippetShare", () => {
  it("cifra uma cópia com chave nova; o link abre com a chave devolvida", async () => {
    mocks.prisma.snippet.findFirst.mockResolvedValue(snippetNoBanco());
    mocks.prisma.snippetShare.create.mockResolvedValue({
      id: "l1",
      createdAt: new Date("2026-11-23T12:00:00Z"),
    });

    const r = await createSnippetShare({ snippetId: "s1", expiry: "snippet" });

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { data } = mocks.prisma.snippetShare.create.mock.calls[0][0];
    expect(data.userId).toBe("user_a");
    expect(data.token).toBe(r.data.token);
    expect(data.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // O que vai ao banco não tem o texto, nem a chave em claro.
    const gravado = Buffer.from(data.blob).toString("latin1");
    expect(gravado).not.toContain("class A");
    expect(Buffer.from(data.keyEnc).toString("latin1")).not.toContain(
      r.data.key,
    );
    expect(decryptText(data.keyEnc, "user_a")).toBe(r.data.key);
    // Quem tem token + chave abre.
    const aberto = await decryptShare(
      Buffer.from(data.blob).toString("base64url"),
      r.data.key,
    );
    expect(aberto.files[0]).toEqual({
      filename: "a.cs",
      content: "class A {\n  int x;\n}",
    });
    expect(aberto.description).toBe("Carga");
    expect(data.expiresAt).toBeNull();
  });

  it("não passa da validade do snippet", async () => {
    const vence = new Date(Date.now() + 2 * 86_400_000);
    mocks.prisma.snippet.findFirst.mockResolvedValue(snippetNoBanco(vence));
    mocks.prisma.snippetShare.create.mockResolvedValue({
      id: "l1",
      createdAt: new Date(),
    });

    await createSnippetShare({ snippetId: "s1", expiry: "1m" });

    expect(
      mocks.prisma.snippetShare.create.mock.calls[0][0].data.expiresAt,
    ).toEqual(vence);
  });

  it("só o dono compartilha: filtra por userId", async () => {
    mocks.prisma.snippet.findFirst.mockResolvedValue(null);
    const r = await createSnippetShare({ snippetId: "s1", expiry: "snippet" });
    expect(r).toEqual({ ok: false, error: "Snippet não encontrado." });
    expect(mocks.prisma.snippet.findFirst.mock.calls[0][0].where).toMatchObject(
      {
        id: "s1",
        userId: "user_a",
      },
    );
    expect(mocks.prisma.snippetShare.create).not.toHaveBeenCalled();
  });

  it("recusa validade inválida e exige sessão", async () => {
    expect(
      (await createSnippetShare({ snippetId: "s1", expiry: "2d" })).ok,
    ).toBe(false);
    mocks.auth.mockResolvedValue({ userId: null });
    await expect(
      createSnippetShare({ snippetId: "s1", expiry: "snippet" }),
    ).rejects.toThrow("Sessão expirada");
  });
});

describe("revokeSnippetShare", () => {
  it("revoga só link do próprio usuário", async () => {
    mocks.prisma.snippetShare.deleteMany.mockResolvedValue({ count: 1 });
    expect((await revokeSnippetShare({ id: "l1" })).ok).toBe(true);
    expect(mocks.prisma.snippetShare.deleteMany).toHaveBeenCalledWith({
      where: { id: "l1", userId: "user_a" },
    });
  });

  it("avisa quando não encontra", async () => {
    mocks.prisma.snippetShare.deleteMany.mockResolvedValue({ count: 0 });
    expect(await revokeSnippetShare({ id: "x" })).toEqual({
      ok: false,
      error: "Link não encontrado.",
    });
  });
});
