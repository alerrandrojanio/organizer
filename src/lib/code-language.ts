/** Linguagem de realce de sintaxe a partir do nome do arquivo (null = sem realce). */

const POR_EXTENSAO: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  json: "json",
  jsonc: "json",
  html: "xml",
  htm: "xml",
  xhtml: "xml",
  xml: "xml",
  svg: "xml",
  vue: "xml",
  csproj: "xml",
  config: "xml",
  css: "css",
  scss: "scss",
  sql: "sql",
  py: "python",
  cs: "csharp",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  ps1: "powershell",
  psm1: "powershell",
  yml: "yaml",
  yaml: "yaml",
  md: "markdown",
  markdown: "markdown",
  java: "java",
  go: "go",
  rs: "rust",
  php: "php",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  kt: "kotlin",
  kts: "kotlin",
  swift: "swift",
  rb: "ruby",
  ini: "ini",
  toml: "ini",
  conf: "ini",
  diff: "diff",
  patch: "diff",
};

export function languageForFilename(filename: string): string | null {
  const nome = filename.trim().toLowerCase();
  if (nome === "dockerfile" || nome.startsWith("dockerfile.")) {
    return "dockerfile";
  }
  const ponto = nome.lastIndexOf(".");
  if (ponto === -1) return null;
  return POR_EXTENSAO[nome.slice(ponto + 1)] ?? null;
}
