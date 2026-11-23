"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { flushSnippetQueue } from "@/lib/snippet-queue-flush";

/**
 * Sem tela: envia os snippets criados offline assim que há conexão (ao abrir
 * o app e quando a internet volta), em qualquer página.
 */
export function SnippetQueueSync() {
  const { userId } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!userId) return;
    const enviar = async () => {
      const { sent, refused } = await flushSnippetQueue(userId);
      if (sent > 0) {
        toast.success(
          sent === 1
            ? "1 snippet guardado offline foi enviado."
            : `${sent} snippets guardados offline foram enviados.`,
        );
        router.refresh();
      }
      if (refused > 0) {
        toast.error(
          "Um snippet guardado offline foi recusado. Veja o motivo na tela de Snippets.",
        );
      }
    };
    void enviar();
    window.addEventListener("online", enviar);
    return () => window.removeEventListener("online", enviar);
  }, [userId, router]);

  return null;
}
