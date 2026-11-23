import { Check } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SharedSnippetView } from "@/components/snippets/shared-snippet-view";
import { expiryLabel } from "@/lib/snippets";
import { getPublicShare } from "@/server/data/shared-snippet-data";

// Link secreto: fora dos buscadores e sem enviar o endereço a outros sites.
export const metadata: Metadata = {
  title: "Snippet compartilhado",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SharedSnippetPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1180px] flex-col gap-8 px-4 py-6 sm:px-8 md:py-10">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Check className="size-4" strokeWidth={2.5} />
        </span>
        Organizer
      </div>
      <Suspense
        fallback={<div className="h-80 animate-pulse rounded-2xl bg-surface" />}
      >
        <Shared params={params} />
      </Suspense>
    </main>
  );
}

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await getPublicShare(token);
  if (!link) notFound();
  return (
    <SharedSnippetView
      blob={link.blob}
      expiryText={expiryLabel(link.expiresAt)}
    />
  );
}
