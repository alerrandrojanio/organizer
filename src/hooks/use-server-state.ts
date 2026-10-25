"use client";

import { useState } from "react";

/**
 * Estado local inicializado com dados do servidor, para atualizações
 * otimistas (drag and drop). Quando o servidor manda dados novos (após o
 * revalidatePath de uma action), o estado local é substituído por eles.
 */
export function useServerState<T>(doServidor: T) {
  const [estado, setEstado] = useState(doServidor);
  const [anterior, setAnterior] = useState(doServidor);
  if (doServidor !== anterior) {
    setAnterior(doServidor);
    setEstado(doServidor);
  }
  return [estado, setEstado] as const;
}
