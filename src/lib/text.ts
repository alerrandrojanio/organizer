/** Remove acentos e caixa para comparar textos ("Reunião" casa com "reuniao"). */
export function normalizeText(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Primeira letra maiúscula, o resto como veio. */
export function capitalize(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Corta no limite de caracteres sem quebrar palavra, com reticências. */
export function truncateWords(texto: string, max: number): string {
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max - 1);
  const ultimoEspaco = corte.lastIndexOf(" ");
  const base = ultimoEspaco > max * 0.5 ? corte.slice(0, ultimoEspaco) : corte;
  return `${base.replace(/[\s,;:.-]+$/, "")}…`;
}

/** Iniciais para avatar de fallback: "Ana Maria Souza" → "AS". */
export function initials(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "";
  return (primeira + ultima).toUpperCase();
}
