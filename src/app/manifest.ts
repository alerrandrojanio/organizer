import type { MetadataRoute } from "next";
import { ROUTES } from "@/lib/routes";

/** Manifesto do PWA: permite instalar o Organizer como app no celular e no PC. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Organizer — Agenda, Trabalho e Ideias",
    short_name: "Organizer",
    description:
      "Agenda semanal, quadro de tarefas e captura rápida de ideias.",
    lang: "pt-BR",
    start_url: ROUTES.calendar,
    scope: "/",
    display: "standalone",
    background_color: "#f8f5ee",
    theme_color: "#bb5a39",
    icons: [
      { src: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Nova ideia", url: ROUTES.ideas },
      { name: "Quadro de tarefas", url: ROUTES.work },
    ],
  };
}
