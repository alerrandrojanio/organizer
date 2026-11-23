import { auth } from "@clerk/nextjs/server";
import { getPrisma } from "@/lib/prisma";
import { decryptText } from "@/server/snippet-crypto";

/**
 * Backup: baixa todos os dados da conta logada em JSON (eventos, quadro com
 * tarefas e checklists, ideias com as imagens em base64, snippets decifrados). Só lê; nada sai da conta de outro usuário.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Entre para exportar." }, { status: 401 });
  }

  const prisma = getPrisma();
  const [usuario, eventos, colunas, ideias, snippets] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true, timeZone: true },
    }),
    prisma.event.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.column.findMany({
      where: { userId },
      orderBy: { position: "asc" },
      include: {
        tasks: {
          where: { userId },
          orderBy: { position: "asc" },
          include: {
            subtasks: { where: { userId }, orderBy: { position: "asc" } },
          },
        },
      },
    }),
    prisma.idea.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: {
        images: { where: { userId }, orderBy: { position: "asc" } },
      },
    }),
    prisma.snippet.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: { files: { where: { userId }, orderBy: { position: "asc" } } },
    }),
  ]);

  const exportadoEm = new Date();
  const corpo = {
    app: "organizer",
    version: 1,
    exportedAt: exportadoEm.toISOString(),
    account: usuario,
    events: eventos,
    board: colunas,
    // Imagens em base64 para o backup ficar completo num arquivo só.
    ideas: ideias.map(({ images, ...ideia }) => ({
      ...ideia,
      images: images.map(({ data, ...img }) => ({
        ...img,
        base64: Buffer.from(data).toString("base64"),
      })),
    })),
    // O backup é do próprio dono: os snippets saem decifrados (legíveis).
    snippets: snippets.map((sn) => ({
      id: sn.id,
      description: sn.description ? decryptText(sn.description, userId) : null,
      expiresAt: sn.expiresAt,
      createdAt: sn.createdAt,
      files: sn.files.map((f) => ({
        filename: decryptText(f.filename, userId),
        content: decryptText(f.content, userId),
      })),
    })),
  };
  const dia = exportadoEm.toISOString().slice(0, 10);

  return new Response(JSON.stringify(corpo, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="organizer-backup-${dia}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
