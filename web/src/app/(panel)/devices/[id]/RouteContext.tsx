"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { DeviceRoute, RoutePointTuple } from "@/lib/api";
import { minuteOf, stops, type Stop } from "./routeMath";

/**
 * Estado do histórico de rotas, dividido entre o mapa (fundo da página) e o card da posição: o modo (agora ou rota),
 * o dia carregado, a faixa de horário mostrada e o ponto escolhido na régua do tempo.
 */
type RouteState = {
  mode: "now" | "route";
  setMode: (m: "now" | "route") => void;
  data: DeviceRoute | null;
  setData: (d: DeviceRoute | null) => void;
  /** faixa mostrada, em minutos do dia (fim incluído) */
  from: number;
  to: number;
  setRange: (from: number, to: number) => void;
  /** pontos do dia dentro da faixa */
  visible: RoutePointTuple[];
  stops: Stop[];
  /** índice (em `visible`) do ponto da régua; null = nenhum */
  cursor: number | null;
  setCursor: (i: number | null) => void;
  /** pede ao mapa para enquadrar a rota (muda a cada pedido) */
  fitNonce: number;
  fit: () => void;
  /** foco num ponto do mapa (ex.: clicar numa parada) */
  focus: { lat: number; lon: number; nonce: number } | null;
  focusAt: (lat: number, lon: number) => void;
};

const Ctx = createContext<RouteState | null>(null);

export function RouteProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<"now" | "route">("now");
  const [data, setDataRaw] = useState<DeviceRoute | null>(null);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(1439);
  const [cursor, setCursor] = useState<number | null>(null);
  const [fitNonce, setFitNonce] = useState(0);
  const [focus, setFocus] = useState<RouteState["focus"]>(null);

  const visible = useMemo(() => (data?.points ?? []).filter((p) => {
    const m = minuteOf(p[0]);
    return m >= from && m <= to;
  }), [data, from, to]);
  const stopList = useMemo(() => stops(visible), [visible]);

  const value: RouteState = {
    mode,
    setMode,
    data,
    setData: (d) => {
      setDataRaw(d);
      setFrom(0);
      setTo(1439);
      setCursor(null);
      setFitNonce((n) => n + 1);
    },
    from,
    to,
    setRange: (f, t) => {
      setFrom(f);
      setTo(t);
      setCursor(null);
      setFitNonce((n) => n + 1);
    },
    visible,
    stops: stopList,
    cursor: cursor !== null && cursor < visible.length ? cursor : null,
    setCursor,
    fitNonce,
    fit: () => setFitNonce((n) => n + 1),
    focus,
    focusAt: (lat, lon) => setFocus((f) => ({ lat, lon, nonce: (f?.nonce ?? 0) + 1 })),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRoute(): RouteState | null {
  return useContext(Ctx);
}
