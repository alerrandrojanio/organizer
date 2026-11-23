import { GripVertical, Mic } from "lucide-react";
import { cn } from "@/lib/utils";

const DIAS = [
  ["SEG", "26"],
  ["TER", "27"],
  ["QUA", "28"],
  ["QUI", "29"],
  ["SEX", "30"],
] as const;

// Eventos do design de referência: coluna, início e duração em horas (a partir das 08:00).
const EVENTOS = [
  {
    dia: 0,
    inicio: 1,
    duracao: 1.5,
    titulo: "Planejamento semanal",
    horario: "09:00 – 10:30",
    cor: "bg-ev-neutral text-ev-neutral-fg border-ev-neutral-border",
  },
  {
    dia: 2,
    inicio: 4,
    duracao: 1.5,
    titulo: "Almoço com cliente",
    horario: "12:00 – 13:30",
    cor: "bg-ev-orange text-ev-orange-fg border-ev-orange-border",
  },
  {
    dia: 3,
    inicio: 6,
    duracao: 2,
    titulo: "Foco: redigir proposta",
    horario: "14:00 – 16:00",
    cor: "bg-ev-green text-ev-green-fg border-ev-green-border",
  },
  {
    dia: 1,
    inicio: 2.5,
    duracao: 1,
    titulo: "Revisão design",
    horario: "10:30 – 11:30",
    cor: "bg-ev-purple text-ev-purple-fg border-ev-purple-border",
  },
];

const HORA_PX = 48;
const HORAS = Array.from(
  { length: 8 },
  (_, h) => `${String(8 + h).padStart(2, "0")}:00`,
);

/**
 * Ilustração da tela de login (no lugar da imagem estática): recortes da
 * agenda e do quadro desenhados com os tokens do tema. Puramente decorativa.
 */
export function AppPreview() {
  return (
    <div aria-hidden className="absolute inset-0 select-none">
      {/* Agenda */}
      <div className="absolute top-[10%] left-[8%] w-[37rem] -rotate-3 rounded-3xl border border-border bg-surface p-5 text-foreground shadow-2xl">
        <p className="text-[10px] font-medium tracking-[0.12em] text-accent-text">
          AGENDA
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">
          26 de out – 1 de nov
        </p>
        <div className="mt-4 grid grid-cols-[2.5rem_repeat(5,minmax(0,1fr))] border-b border-border pb-2">
          <span />
          {DIAS.map(([dia, numero]) => (
            <span key={dia} className="flex flex-col items-center">
              <span className="text-[10px] text-muted-foreground">{dia}</span>
              <span className="text-base font-semibold">{numero}</span>
            </span>
          ))}
        </div>
        <div
          className="relative grid grid-cols-[2.5rem_repeat(5,minmax(0,1fr))]"
          style={{ height: 8 * HORA_PX }}
        >
          <div className="relative">
            {HORAS.map((hora, h) => (
              <span
                key={hora}
                className="absolute text-[10px] text-muted-foreground"
                style={{ top: h * HORA_PX + 2 }}
              >
                {hora}
              </span>
            ))}
          </div>
          {DIAS.map(([dia], i) => (
            <div key={dia} className="relative border-l border-border/60">
              {EVENTOS.filter((e) => e.dia === i).map((e) => (
                <div
                  key={e.titulo}
                  className={cn(
                    "absolute inset-x-1 overflow-hidden rounded-lg border px-2 py-1 shadow-sm",
                    e.cor,
                  )}
                  style={{
                    top: e.inicio * HORA_PX + 2,
                    height: e.duracao * HORA_PX - 4,
                  }}
                >
                  <span className="flex items-start gap-1">
                    <span
                      className={cn(
                        "flex-1 text-[11px] leading-tight font-semibold",
                        e.duracao > 1 ? "line-clamp-2" : "line-clamp-1",
                      )}
                    >
                      {e.titulo}
                    </span>
                    <GripVertical className="size-3 shrink-0 opacity-50" />
                  </span>
                  <span className="mt-0.5 block text-[10px] whitespace-nowrap opacity-80">
                    {e.horario}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <span className="absolute right-5 bottom-5 grid size-11 place-items-center rounded-full bg-mic text-mic-foreground shadow-lg">
          <Mic className="size-5" />
        </span>
      </div>

      {/* Quadro de tarefas */}
      <div className="absolute right-[6%] bottom-[8%] w-72 rotate-2 rounded-3xl border border-border bg-surface p-4 text-foreground shadow-2xl">
        <p className="mb-3 flex items-center justify-between text-sm font-semibold">
          Fazendo
          <span className="rounded-full bg-surface-muted px-2 text-[11px] font-normal text-muted-foreground">
            2
          </span>
        </p>
        {[
          { titulo: "Redigir proposta", feitas: 2, total: 3 },
          { titulo: "Preparar apresentação", feitas: 3, total: 3 },
        ].map((t) => (
          <div
            key={t.titulo}
            className="mb-2 rounded-2xl border border-border bg-surface p-3 shadow-sm"
          >
            <p className="text-xs font-semibold">{t.titulo}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={cn(
                    "h-full rounded-full",
                    t.feitas === t.total ? "bg-success" : "bg-accent",
                  )}
                  style={{ width: `${(t.feitas / t.total) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground">
                {t.feitas}/{t.total}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
