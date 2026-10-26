import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    serverActions: {
      // Imagens coladas nas ideias: até 4 de 1,5 MB por envio, com folga
      // para o cabeçalho multipart (o padrão é 1 MB).
      bodySizeLimit: "8mb",
    },
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // O app abre no calendário (Agenda).
    return [{ source: "/", destination: "/calendar", permanent: false }];
  },
};

export default nextConfig;
