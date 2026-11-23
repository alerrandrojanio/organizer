import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

/** Seta de voltar no canto esquerdo, acima do cabeçalho. */
export function BackLink({
  href,
  label = "Voltar para os snippets",
}: {
  href: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={buttonClasses({
        variant: "outline",
        size: "icon",
      })}
    >
      <ArrowLeft className="size-4" />
    </Link>
  );
}
