/** Texto da coluna de números: "1\n2\n3…", um por linha do código. */
export function lineNumbersText(lines: number): string {
  let texto = "1";
  for (let i = 2; i <= lines; i++) texto += `\n${i}`;
  return texto;
}

/** Fonte e altura de linha compartilhadas por editor e visualizador (números alinhados). */
export const CODE_TEXT = "font-mono text-[13px] leading-5";
export const CODE_TAB_SIZE = 4;
