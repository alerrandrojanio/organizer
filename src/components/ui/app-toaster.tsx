"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/hooks/use-theme";

/** Toasts (sonner) acompanhando o tema do app. */
export function AppToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved === "light" ? "light" : "dark"}
      position="bottom-center"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "rounded-xl! border-border! bg-surface! text-foreground! shadow-lg!",
          description: "text-muted-foreground!",
          actionButton: "bg-accent! text-accent-foreground!",
        },
      }}
    />
  );
}
