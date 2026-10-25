"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

const sizes = {
  sm: "w-[min(calc(100vw-2rem),24rem)]",
  md: "w-[min(calc(100vw-2rem),32rem)]",
  lg: "w-[min(calc(100vw-2rem),40rem)]",
} as const;

/**
 * Modal sobre o <dialog> nativo: foco preso, Esc fecha e o conteúdo fica na
 * camada superior (nada vaza nem fica atrás). A largura é fixa por tamanho,
 * então o conteúdo não empurra o modal.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  size?: keyof typeof sizes;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: o clique é só no fundo escurecido; pelo teclado, Esc fecha (onCancel).
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Clique no fundo escurecido (fora da caixa) fecha.
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl",
        sizes[size],
      )}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold" title={title}>
                {title}
              </h2>
              {description ? (
                <div className="mt-0.5 text-sm text-muted-foreground">
                  {description}
                </div>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Fechar"
            >
              <X className="size-4" />
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {children}
          </div>
          {footer ? (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
              {footer}
            </footer>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
