import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell/page-header";
import { BackLink } from "@/components/snippets/back-link";
import { SnippetEditor } from "@/components/snippets/snippet-editor";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "Novo snippet" };

export default function NewSnippetPage() {
  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-8">
      <PageHeader
        label="Snippets"
        title="Novo snippet"
        leading={<BackLink href={ROUTES.snippets} />}
      />
      <SnippetEditor />
    </div>
  );
}
