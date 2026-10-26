import { getPrisma } from "@/lib/prisma";
import { idSchema } from "@/lib/schemas";
import { isValidIdeaImageRequest } from "@/server/image-urls";

/**
 * Serve uma imagem de ideia pela URL assinada que a página gerou para o dono
 * (ver `signedIdeaImageUrl`). Não usa a sessão: o token do Clerk pode expirar
 * entre a página carregar e o `<img>` pedir a imagem, e aí ela sumiria.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/ideas/images/[id]">,
) {
  const parsed = idSchema.safeParse(await ctx.params);
  if (!parsed.success) return new Response(null, { status: 404 });
  const { id } = parsed.data;

  const url = new URL(request.url);
  const exp = url.searchParams.get("exp");
  if (!isValidIdeaImageRequest(id, exp, url.searchParams.get("sig"))) {
    return new Response(null, { status: 403 });
  }

  const imagem = await getPrisma().ideaImage.findFirst({
    where: { id },
    select: { mimeType: true, data: true },
  });
  if (!imagem) return new Response(null, { status: 404 });

  // A URL muda quando a assinatura vence: dá para guardar até lá.
  const restante = Math.max(0, Number(exp) - Math.floor(Date.now() / 1000));
  return new Response(imagem.data, {
    headers: {
      "Content-Type": imagem.mimeType,
      "Content-Length": String(imagem.data.length),
      "Cache-Control": `private, max-age=${restante}, immutable`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
