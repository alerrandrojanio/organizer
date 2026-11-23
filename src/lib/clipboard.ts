/**
 * Copia o texto para a área de transferência. Usa a API moderna e, onde ela
 * não existe ou é bloqueada (http, iframe), cai num <textarea> temporário.
 */
export async function copyText(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // segue para o plano B
  }
  try {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copiou = document.execCommand("copy");
    area.remove();
    return copiou;
  } catch {
    return false;
  }
}
