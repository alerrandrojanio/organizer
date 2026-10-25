"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

/*
 * O TypeScript só tipa os resultados da Web Speech API, não o reconhecedor.
 * Declaramos o mínimo que usamos. Chrome e Edge expõem `webkitSpeechRecognition`;
 * Safari, `SpeechRecognition`. Firefox ainda não suporta.
 */
type Reconhecedor = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult:
    | ((e: {
        resultIndex: number;
        results: SpeechRecognitionResultList;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type ConstrutorReconhecedor = new () => Reconhecedor;

function construtor(): ConstrutorReconhecedor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: ConstrutorReconhecedor;
    webkitSpeechRecognition?: ConstrutorReconhecedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const MENSAGENS_DE_ERRO: Record<string, string> = {
  "not-allowed": "Permita o uso do microfone no navegador para ditar.",
  "service-not-allowed": "Permita o uso do microfone no navegador para ditar.",
  "audio-capture": "Nenhum microfone encontrado.",
  // O Chrome/Edge mandam o áudio para os servidores do Google/Microsoft. Brave,
  // Opera, Vivaldi e similares têm a API mas não o serviço: sempre caem aqui.
  network:
    "O serviço de voz do navegador não respondeu. Use o Chrome ou o Edge (Brave, Opera e Vivaldi não oferecem ditado) e confira se VPN ou firewall não o bloqueiam.",
  "language-not-supported": "O navegador não reconhece fala em português.",
};

export const SPEECH_UNSUPPORTED_MESSAGE =
  "Seu navegador não tem ditado por voz. Use o Chrome, o Edge ou o Safari.";

const semAssinatura = () => () => {};

export type SpeechOptions = {
  /** Continua ouvindo depois das pausas, até `stop()`. */
  continuous?: boolean;
  /** Chamado a cada trecho final reconhecido. */
  onFinal?: (texto: string) => void;
  /** Chamado quando o reconhecimento termina (com tudo que foi dito). */
  onEnd?: (textoCompleto: string) => void;
};

/** Ditado em pt-BR com a Web Speech API do navegador. */
export function useSpeechRecognition({
  continuous = false,
  onFinal,
  onEnd,
}: SpeechOptions = {}) {
  const supported = useSyncExternalStore(
    semAssinatura,
    () => construtor() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reconhecedorRef = useRef<Reconhecedor | null>(null);
  const textoRef = useRef("");
  // Callbacks mais recentes, sem reiniciar o reconhecimento a cada render.
  const callbacksRef = useRef({ onFinal, onEnd });
  useEffect(() => {
    callbacksRef.current = { onFinal, onEnd };
  });

  const stop = useCallback(() => {
    reconhecedorRef.current?.stop();
  }, []);

  /** Interrompe sem disparar os callbacks (o resultado é descartado). */
  const descartar = useCallback(() => {
    const r = reconhecedorRef.current;
    if (!r) return;
    r.onresult = null;
    r.onerror = null;
    r.onend = null;
    r.abort();
    reconhecedorRef.current = null;
    setListening(false);
    setInterim("");
  }, []);

  const start = useCallback(() => {
    const Construtor = construtor();
    if (!Construtor) {
      setError(SPEECH_UNSUPPORTED_MESSAGE);
      return false;
    }
    descartar();

    const r = new Construtor();
    r.lang = "pt-BR";
    r.continuous = continuous;
    r.interimResults = true;
    textoRef.current = "";
    let falhou = false;
    setInterim("");
    setError(null);

    r.onresult = (e) => {
      let provisorio = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const resultado = e.results[i];
        const trecho = resultado[0]?.transcript ?? "";
        if (resultado.isFinal) {
          const limpo = trecho.trim();
          if (limpo) {
            textoRef.current = `${textoRef.current} ${limpo}`.trim();
            callbacksRef.current.onFinal?.(limpo);
          }
        } else {
          provisorio += trecho;
        }
      }
      setInterim(provisorio.trim());
    };
    r.onerror = (e) => {
      // "no-speech" e "aborted" não são erros para o usuário.
      if (e.error === "no-speech" || e.error === "aborted") return;
      falhou = true;
      setError(
        MENSAGENS_DE_ERRO[e.error] ?? "Não foi possível ouvir. Tente de novo.",
      );
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
      reconhecedorRef.current = null;
      // Com erro (ex.: microfone bloqueado), o painel de erro já explica.
      if (!falhou) callbacksRef.current.onEnd?.(textoRef.current);
    };

    reconhecedorRef.current = r;
    try {
      r.start();
      setListening(true);
      return true;
    } catch {
      setError("Não foi possível iniciar o microfone. Tente de novo.");
      return false;
    }
  }, [continuous, descartar]);

  // Sai da página: desliga o microfone sem disparar callbacks.
  useEffect(() => descartar, [descartar]);

  return {
    supported,
    listening,
    interim,
    error,
    start,
    stop,
    cancel: descartar,
    dismissError: () => setError(null),
  };
}
