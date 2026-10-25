import { DEFAULT_EVENT_MINUTES, defaultEndMinute } from "./calendar-layout";
import {
  addDaysISO,
  isValidISODate,
  MINUTES_PER_DAY,
  parseISODate,
  startOfWeekISO,
  weekdayIndex,
} from "./dates";
import { capitalize, normalizeText } from "./text";

/**
 * NLP básico para a entrada de voz da agenda.
 *
 * Recebe a frase transcrita ("almoço com cliente quarta ao meio-dia por uma
 * hora e meia"), encontra as expressões de data, horário e duração, e usa o
 * que sobrou como título. Não é um parser completo de português: cobre as
 * formas mais comuns de ditar um compromisso e sempre devolve uma sugestão,
 * que o usuário confere no modal antes de salvar.
 */

export type VoiceEventSuggestion = {
  title: string;
  /** "yyyy-MM-dd". */
  date: string;
  startMinute: number;
  endMinute: number;
  /** O que foi realmente reconhecido na frase (o resto é sugestão padrão). */
  detected: { date: boolean; time: boolean; duration: boolean };
};

export type VoiceParseContext = {
  /** Hoje, "yyyy-MM-dd", no fuso do usuário. */
  today: string;
  /** Minutos desde a meia-noite agora; usado para sugerir o próximo horário. */
  nowMinutes?: number;
};

type Token = {
  /** Como foi ditado (vai para o título). */
  original: string;
  /** Sem acento, minúsculo e sem pontuação nas pontas. */
  plain: string;
  /** Como `plain`, com números por extenso trocados por algarismos. */
  norm: string;
};

const NUMEROS: Record<string, string> = {
  um: "1",
  uma: "1",
  dois: "2",
  duas: "2",
  tres: "3",
  quatro: "4",
  cinco: "5",
  seis: "6",
  sete: "7",
  oito: "8",
  nove: "9",
  dez: "10",
  onze: "11",
  doze: "12",
  treze: "13",
  quatorze: "14",
  catorze: "14",
  quinze: "15",
  dezesseis: "16",
  dezessete: "17",
  dezoito: "18",
  dezenove: "19",
  vinte: "20",
  trinta: "30",
  quarenta: "40",
  cinquenta: "50",
};

const MESES = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

// Mesma ordem de weekdayIndex (domingo = 0).
const DIAS_SEMANA = [
  "domingo",
  "segunda",
  "terca",
  "quarta",
  "quinta",
  "sexta",
  "sabado",
];

// Um horário falado: "15h", "15:30", "15h30", "9 e meia", "3 da tarde",
// "meio-dia", "10 horas e 15 minutos".
const PERIODO = String.raw`(?:\s+(?:da|de|pela|a)\s+(?:manha|tarde|noite|madrugada))?`;
const HORA = String.raw`(?:meio[- ]dia|meia[- ]noite|\d{1,2}(?::\d{2}|h\d{2}|h)?(?:\s+(?:horas?|hs?|hrs?))?(?:\s+e\s+(?:meia|\d{1,2})(?:\s+min(?:utos?)?)?)?)${PERIODO}`;
const HORA_EXPLICITA = String.raw`\d{1,2}(?::\d{2}|h\d{0,2})`;

const RE_INTERVALO = new RegExp(
  String.raw`\b(?:das?|de|entre|dos?)\s+(${HORA})\s+(?:as|a|ate|e)\s+(${HORA})(?![\w:])`,
  "g",
);
const RE_INTERVALO_HIFEN = new RegExp(
  String.raw`\b(${HORA_EXPLICITA})\s*-\s*(${HORA_EXPLICITA}|\d{1,2})(?![\w:])`,
  "g",
);
const RE_DURACAO =
  /\b(?:por|durante|(?:com\s+)?duracao\s+de)\s+(meia\s+hora|\d{1,2}\s*h\s*\d{2}|\d{1,3}\s*(?:h|hs|hrs?|horas?)(?:\s+e\s+(?:meia|\d{1,2}(?:\s+min(?:utos?)?)?))?|\d{1,3}\s*(?:min|minutos?))(?![\w:])/g;
const RE_HORA_COM_PREPOSICAO = new RegExp(
  String.raw`\b(?:as|ao|a|pelas?|perto\s+das|la\s+pelas)\s+(${HORA})(?![\w:])`,
  "g",
);
const RE_HORA_SOLTA = new RegExp(
  String.raw`\b(meio[- ]dia|meia[- ]noite|${HORA_EXPLICITA}${PERIODO})(?![\w:])`,
  "g",
);
const RE_SO_PERIODO = /\b(?:de|pela|a|na)\s+(manha|tarde|noite)\b/g;

const RE_DEPOIS_DE_AMANHA = /\bdepois\s+de\s+amanha\b/g;
const RE_AMANHA = /\bamanha\b/g;
const RE_HOJE = /\bhoje\b/g;
const RE_DIA_SEMANA = new RegExp(
  String.raw`\b(?:(?:na|no|nesta|neste|nessa|nesse|esta|este|essa|esse|para|pra)\s+)?(?:(proxim[ao])\s+)?(${DIAS_SEMANA.join("|")})(?:[- ]feira)?(?:\s+(que\s+vem|da\s+semana\s+que\s+vem|da\s+proxima\s+semana))?\b`,
  "g",
);
const RE_DATA_COMPLETA = new RegExp(
  String.raw`\b(?:(?:no|para\s+o|pro)\s+)?(?:dia\s+)?(\d{1,2})(?:\s+de\s+|/)(\d{1,2}|${MESES.join("|")})(?:(?:\s+de\s+|/)(\d{4}|\d{2}))?\b`,
  "g",
);
const RE_SO_DIA = /\b(?:(?:no|para\s+o|pro)\s+)?dia\s+(\d{1,2})\b/g;

// Palavras de comando no começo da frase ("marcar uma reunião..." → "reunião").
const RE_COMANDO =
  /^(?:(?:por\s+favor|ok|ei)\s+)?(?:(?:me\s+)?lembr(?:ar|e|e-me)(?:\s+de)?|marcar|marque|marca|agendar|agende|agenda|criar|crie|cria|adicionar|adicione|adiciona|colocar|coloque|coloca|novo|nova)(?:\s+(?:um|uma|o|a))?(?:\s+(?:evento|compromisso|lembrete))?(?:\s+(?:de|para|pra))?(?:\s|$)/;
const CONECTIVOS = new Set([
  "e",
  "de",
  "da",
  "do",
  "na",
  "no",
  "as",
  "a",
  "ao",
  "para",
  "pra",
  "em",
  "com",
  "por",
]);

function tokenize(texto: string): Token[] {
  return texto
    .normalize("NFC")
    .split(/\s+/)
    .map((original) => {
      const plain = normalizeText(original).replace(
        /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,
        "",
      );
      return { original, plain, norm: NUMEROS[plain] ?? plain };
    })
    .filter((t) => t.plain.length > 0);
}

/** Lê um horário falado. Retorna minutos desde 00:00 ou null se for inválido. */
export function parseSpokenTime(expr: string): number | null {
  const s = expr.trim();
  const periodo = /(manha|tarde|noite|madrugada)$/.exec(s)?.[1];

  if (/^meio[- ]dia/.test(s)) return 12 * 60;
  if (/^meia[- ]noite/.test(s)) return 0;

  const m = /^(\d{1,2})(?::(\d{2})|h(\d{2}))?/.exec(s);
  if (!m) return null;
  let hora = Number(m[1]);
  let minuto = Number(m[2] ?? m[3] ?? 0);

  const fracao = /\se\s(meia|\d{1,2})/.exec(s)?.[1];
  if (fracao) minuto = fracao === "meia" ? 30 : Number(fracao);

  if (periodo === "tarde" || periodo === "noite") {
    if (hora < 12) hora += 12;
    else if (hora === 12 && periodo === "noite") hora = 0;
  } else if (!periodo && hora >= 1 && hora <= 6 && !s.startsWith("0")) {
    // "às 3" quase sempre é 15:00 numa agenda; "às 03:00" fica de madrugada.
    hora += 12;
  }

  if (hora > 23 || minuto > 59) return null;
  return hora * 60 + minuto;
}

/** Lê uma duração falada ("1 hora e meia", "45 minutos", "1h30"). */
export function parseSpokenDuration(expr: string): number | null {
  const s = expr.trim();
  if (/^meia\s+hora/.test(s)) return 30;

  const compacta = /^(\d{1,2})\s*h\s*(\d{2})$/.exec(s);
  if (compacta) return Number(compacta[1]) * 60 + Number(compacta[2]);

  const horas = /^(\d{1,3})\s*(?:h|hs|hrs?|horas?)\b/.exec(s);
  if (horas) {
    let total = Number(horas[1]) * 60;
    const fracao = /\se\s(meia|\d{1,2})/.exec(s)?.[1];
    if (fracao) total += fracao === "meia" ? 30 : Number(fracao);
    return total;
  }

  const minutos = /^(\d{1,3})\s*(?:min|minutos?)$/.exec(s);
  if (minutos) return Number(minutos[1]);
  return null;
}

function mesDe(valor: string): number | null {
  if (/^\d+$/.test(valor)) {
    const n = Number(valor);
    return n >= 1 && n <= 12 ? n : null;
  }
  const i = MESES.indexOf(valor);
  return i === -1 ? null : i + 1;
}

function isoDe(ano: number, mes: number, dia: number): string | null {
  const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  return isValidISODate(iso) ? iso : null;
}

/** Próxima data (a partir de hoje) com esse dia do mês. */
function proximoDiaDoMes(hoje: string, dia: number): string | null {
  const ref = parseISODate(hoje);
  let ano = ref.getUTCFullYear();
  let mes = ref.getUTCMonth() + 1;
  for (let i = 0; i < 12; i++) {
    const iso = isoDe(ano, mes, dia);
    if (iso && iso >= hoje) return iso;
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }
  return null;
}

export function parseVoiceEvent(
  texto: string,
  { today, nowMinutes }: VoiceParseContext,
): VoiceEventSuggestion {
  const tokens = tokenize(texto);
  const inicios: number[] = [];
  let pos = 0;
  for (const t of tokens) {
    inicios.push(pos);
    pos += t.norm.length + 1;
  }
  const frase = tokens.map((t) => t.norm).join(" ");
  const consumido = tokens.map(() => false);

  const tokensDoTrecho = (inicio: number, fim: number) =>
    inicios.flatMap((p, i) => (p >= inicio && p < fim ? [i] : []));

  /** Primeira ocorrência cujos tokens ainda não foram usados por outra regra. */
  const encontrar = (re: RegExp): RegExpExecArray | null => {
    for (const m of frase.matchAll(re)) {
      const idx = tokensDoTrecho(m.index, m.index + m[0].length);
      if (idx.length > 0 && idx.every((i) => !consumido[i])) {
        for (const i of idx) consumido[i] = true;
        return m as RegExpExecArray;
      }
    }
    return null;
  };

  // --- Horário e duração -------------------------------------------------
  let inicio: number | null = null;
  let fim: number | null = null;
  let duracao: number | null = null;

  const intervalo = encontrar(RE_INTERVALO) ?? encontrar(RE_INTERVALO_HIFEN);
  if (intervalo) {
    inicio = parseSpokenTime(intervalo[1]);
    fim = parseSpokenTime(intervalo[2]);
    if (inicio !== null && fim !== null && fim <= inicio) {
      // "das 11 às 1" → 11:00–13:00.
      fim = fim + 12 * 60 > inicio && fim < 12 * 60 ? fim + 12 * 60 : null;
    }
  }

  const dur = encontrar(RE_DURACAO);
  if (dur) duracao = parseSpokenDuration(dur[1]);

  if (inicio === null) {
    const hora = encontrar(RE_HORA_COM_PREPOSICAO) ?? encontrar(RE_HORA_SOLTA);
    if (hora) inicio = parseSpokenTime(hora[1]);
  }

  // --- Data ----------------------------------------------------------------
  let data: string | null = null;

  if (encontrar(RE_DEPOIS_DE_AMANHA)) data = addDaysISO(today, 2);
  else if (encontrar(RE_AMANHA)) data = addDaysISO(today, 1);
  else if (encontrar(RE_HOJE)) data = today;

  if (!data) {
    const ds = encontrar(RE_DIA_SEMANA);
    if (ds) {
      const alvo = DIAS_SEMANA.indexOf(ds[2]);
      const sufixo = ds[3] ?? "";
      if (sufixo.includes("semana")) {
        // "quarta da semana que vem" = a quarta da próxima semana do calendário.
        data = addDaysISO(startOfWeekISO(today), 7 + alvo);
      } else {
        let diff = (alvo - weekdayIndex(today) + 7) % 7;
        if (diff === 0 && (ds[1] || sufixo)) diff = 7;
        data = addDaysISO(today, diff);
      }
    }
  }

  if (!data) {
    const dc = encontrar(RE_DATA_COMPLETA);
    const mes = dc ? mesDe(dc[2]) : null;
    if (dc && mes) {
      const dia = Number(dc[1]);
      const anoHoje = parseISODate(today).getUTCFullYear();
      if (dc[3]) {
        const ano = dc[3].length === 2 ? 2000 + Number(dc[3]) : Number(dc[3]);
        data = isoDe(ano, mes, dia);
      } else {
        const esteAno = isoDe(anoHoje, mes, dia);
        // Data já passada sem ano dito = ano que vem.
        data =
          esteAno && esteAno < today ? isoDe(anoHoje + 1, mes, dia) : esteAno;
      }
    }
  }

  if (!data) {
    const sd = encontrar(RE_SO_DIA);
    if (sd) data = proximoDiaDoMes(today, Number(sd[1]));
  }

  // "amanhã de manhã", "hoje à noite": sem hora, mas com um período do dia.
  if (inicio === null) {
    const periodo = encontrar(RE_SO_PERIODO);
    if (periodo) {
      inicio = { manha: 9 * 60, tarde: 14 * 60, noite: 19 * 60 }[
        periodo[1] as "manha" | "tarde" | "noite"
      ];
    }
  }

  // --- Sugestões para o que não foi dito ------------------------------------
  const detected = {
    date: data !== null,
    time: inicio !== null,
    duration: fim !== null || duracao !== null,
  };

  if (data === null) {
    // Horário que já passou hoje, sem dia dito, provavelmente é amanhã.
    const jaPassou =
      inicio !== null && nowMinutes !== undefined && inicio <= nowMinutes;
    data = jaPassou ? addDaysISO(today, 1) : today;
  }

  if (inicio === null) {
    const proximaHora =
      nowMinutes === undefined
        ? 9 * 60
        : (Math.floor(nowMinutes / 60) + 1) * 60;
    inicio =
      data === today ? Math.min(proximaHora, MINUTES_PER_DAY - 60) : 9 * 60;
  }

  if (fim === null) {
    fim = defaultEndMinute(inicio, duracao ?? DEFAULT_EVENT_MINUTES);
  }

  return {
    title: montarTitulo(tokens, consumido),
    date: data,
    startMinute: inicio,
    endMinute: fim,
    detected,
  };
}

function montarTitulo(tokens: Token[], consumido: boolean[]): string {
  let restantes = tokens.filter((_, i) => !consumido[i]);

  const comando = RE_COMANDO.exec(restantes.map((t) => t.plain).join(" "));
  if (comando) {
    const palavras = comando[0].trim().split(/\s+/).filter(Boolean).length;
    restantes = restantes.slice(palavras);
  }

  while (restantes.length > 0 && CONECTIVOS.has(restantes[0].plain)) {
    restantes = restantes.slice(1);
  }
  while (
    restantes.length > 0 &&
    CONECTIVOS.has(restantes.at(-1)?.plain ?? "")
  ) {
    restantes = restantes.slice(0, -1);
  }

  const titulo = restantes
    .map((t) => t.original)
    .join(" ")
    .replace(/[\s,;:.!?-]+$/, "");
  return titulo ? capitalize(titulo) : "Novo evento";
}
