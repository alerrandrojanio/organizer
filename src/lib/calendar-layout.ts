import { MINUTES_PER_DAY } from "./dates";

/** Granularidade do grid: arrastar e clicar encaixam em blocos de 15 min. */
export const SNAP_MINUTES = 15;

/** Duração padrão de um evento novo. */
export const DEFAULT_EVENT_MINUTES = 60;

type TimedItem = { id: string; startMinute: number; endMinute: number };

export type LaidOutItem<T extends TimedItem> = T & {
  /** Faixa (0-based) ocupada dentro do grupo de eventos sobrepostos. */
  lane: number;
  /** Total de faixas do grupo: a largura do card é 1/lanes da coluna. */
  lanes: number;
};

/**
 * Distribui os eventos de um dia em faixas, como no Google Agenda: eventos que
 * se sobrepõem ficam lado a lado; os que não se tocam usam a largura toda.
 */
export function layoutDayEvents<T extends TimedItem>(
  eventos: T[],
): LaidOutItem<T>[] {
  const ordenados = [...eventos].sort(
    (a, b) =>
      a.startMinute - b.startMinute ||
      b.endMinute - a.endMinute ||
      a.id.localeCompare(b.id),
  );

  const resultado: LaidOutItem<T>[] = [];
  let grupo: LaidOutItem<T>[] = [];
  let fimDoGrupo = 0;
  // Fim do último evento de cada faixa do grupo atual.
  let faixas: number[] = [];

  const fecharGrupo = () => {
    for (const item of grupo) item.lanes = faixas.length;
    resultado.push(...grupo);
    grupo = [];
    faixas = [];
  };

  for (const evento of ordenados) {
    if (grupo.length > 0 && evento.startMinute >= fimDoGrupo) fecharGrupo();

    let lane = faixas.findIndex((fim) => fim <= evento.startMinute);
    if (lane === -1) {
      lane = faixas.length;
      faixas.push(evento.endMinute);
    } else {
      faixas[lane] = evento.endMinute;
    }

    fimDoGrupo =
      grupo.length === 0
        ? evento.endMinute
        : Math.max(fimDoGrupo, evento.endMinute);
    grupo.push({ ...evento, lane, lanes: 1 });
  }
  if (grupo.length > 0) fecharGrupo();

  return resultado;
}

/** Arredonda para o bloco de 15 min mais próximo. */
export function snapMinutes(minutos: number, passo = SNAP_MINUTES): number {
  return Math.round(minutos / passo) * passo;
}

/**
 * Novo início de um evento arrastado `deltaPx` na vertical, encaixado em 15 min
 * e sem deixar o evento sair do dia (nem antes de 00:00, nem depois de 24:00).
 */
export function draggedStartMinute(
  inicio: number,
  duracao: number,
  deltaPx: number,
  pxPorHora: number,
): number {
  const deslocamento = snapMinutes((deltaPx / pxPorHora) * 60);
  const maximo = MINUTES_PER_DAY - duracao;
  return Math.min(Math.max(inicio + deslocamento, 0), maximo);
}

/** Minuto clicado numa coluna do grid (encaixado para baixo em 15 min). */
export function minuteFromOffset(offsetPx: number, pxPorHora: number): number {
  const minutos = Math.floor((offsetPx / pxPorHora) * 60);
  const encaixado = Math.floor(minutos / SNAP_MINUTES) * SNAP_MINUTES;
  return Math.min(Math.max(encaixado, 0), MINUTES_PER_DAY - SNAP_MINUTES);
}

/** Fim de um evento que começa em `inicio`, sem passar de 24:00. */
export function defaultEndMinute(
  inicio: number,
  duracao = DEFAULT_EVENT_MINUTES,
): number {
  return Math.min(inicio + duracao, MINUTES_PER_DAY);
}
