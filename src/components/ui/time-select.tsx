import { Clock } from "lucide-react";
import { SNAP_MINUTES } from "@/lib/calendar-layout";
import { MINUTES_PER_DAY, minutesToTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { inputClasses } from "./field";

/** Horário em blocos de 15 minutos (valor em minutos desde 00:00). */
export function TimeSelect({
  id,
  value,
  onChange,
  min = 0,
  max = MINUTES_PER_DAY - SNAP_MINUTES,
  invalid,
}: {
  id?: string;
  value: number;
  onChange: (minutos: number) => void;
  min?: number;
  max?: number;
  invalid?: boolean;
}) {
  const opcoes: number[] = [];
  for (let m = min; m <= max; m += SNAP_MINUTES) opcoes.push(m);
  // Valor fora da grade (ex.: veio de outro lugar com 09:10): mantém visível.
  if (!opcoes.includes(value)) opcoes.push(value);
  opcoes.sort((a, b) => a - b);

  return (
    <div className="relative min-w-0">
      <Clock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-invalid={invalid || undefined}
        className={cn(inputClasses, "appearance-none pl-9 tabular-nums")}
      >
        {opcoes.map((m) => (
          <option key={m} value={m}>
            {minutesToTime(m)}
          </option>
        ))}
      </select>
    </div>
  );
}
