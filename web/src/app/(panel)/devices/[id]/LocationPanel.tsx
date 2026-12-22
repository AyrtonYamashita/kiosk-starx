"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Toggle } from "@/components/Toggle";
import { Route as RouteIcon, MapPin, Settings2 } from "lucide-react";
import { Drawer } from "@/components/Drawer";
import { useActionToast } from "@/components/Toasts";
import { getDeviceRoute, setRouteSchedule, type FormState } from "@/lib/actions";
import type { RouteSchedule } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { useRoute } from "./RouteContext";
import { clock, dayName, duration, hhmm, km, scheduleText, todayIso, travelled } from "./routeMath";

type Loc = { lat: number; lon: number; accuracyM: number | null; provider: string | null; at: string };

/** Última posição: coordenadas, precisão, fonte e idade, com o atalho para o Google Maps. */
function NowView({ location, enabled }: { location: Loc | null; enabled: boolean }) {
  if (!enabled) return <p className="device-empty">Localização desligada no perfil (Segurança → Enviar a localização ao painel).</p>;
  if (!location || typeof location.lat !== "number") return <p className="device-empty">Ainda sem posição: o aparelho precisa do app 0.4.4 ou mais novo e da localização ligada.</p>;
  const provider = location.provider === "gps" ? "GPS" : location.provider === "network" ? "Rede" : (location.provider ?? "—");
  return (
    <>
      <dl className="kv device-kv">
        <dt>Coordenadas</dt>
        <dd className="mono">
          {location.lat.toFixed(6)}, {location.lon.toFixed(6)}
        </dd>
        <dt>Precisão</dt>
        <dd className="mono">{location.accuracyM !== null ? `± ${Math.round(location.accuracyM)} m` : "—"}</dd>
        <dt>Fonte</dt>
        <dd>{provider}</dd>
        <dt>Atualizada</dt>
        <dd title={dateTime(location.at)} suppressHydrationWarning>
          {ago(location.at)}
        </dd>
      </dl>
      <a href={`https://www.google.com/maps?q=${location.lat},${location.lon}`} target="_blank" rel="noreferrer" className="device-link">
        Abrir no Google Maps
      </a>
    </>
  );
}

const WEEKDAYS = [
  [1, "Seg"],
  [2, "Ter"],
  [3, "Qua"],
  [4, "Qui"],
  [5, "Sex"],
  [6, "Sáb"],
  [0, "Dom"],
] as const;

/** Expediente da gravação (vale para todos os celulares da empresa). */
function ScheduleForm({ schedule, onSaved }: { schedule: RouteSchedule; onSaved: () => void }) {
  const [on, setOn] = useState(schedule.on);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await setRouteSchedule(prev, form);
    if (r?.ok) onSaved();
    return r;
  }, undefined);
  useActionToast(state);
  return (
    <form action={action} className="stack route-schedule">
      <p className="muted small">
        O app grava por onde o celular passa só nesse horário, no fuso da operação. Fora dele, o painel fica só com a última posição. Os pontos são apagados depois de 30 dias.
      </p>
      <label className="switch-row">
        <span className="switch-text">
          <span>Gravar o histórico de rotas</span>
          <span className="muted small">Vale para todos os celulares da empresa (coletores não gravam).</span>
        </span>
        <input type="hidden" name="on" value={on ? "1" : "0"} />
        <Toggle checked={on} onCheckedChange={setOn} />
      </label>
      <fieldset className={`route-days${on ? "" : " off"}`}>
        <legend>Dias</legend>
        {WEEKDAYS.map(([d, label]) => (
          <label key={d} className="route-day">
            <input type="checkbox" name="days" value={d} defaultChecked={schedule.days.includes(d)} /> {label}
          </label>
        ))}
      </fieldset>
      <div className="row route-hours">
        <label>
          Das
          <input type="time" name="start" defaultValue={hhmm(schedule.start)} required />
        </label>
        <label>
          Às
          <input type="time" name="end" defaultValue={schedule.end === 1440 ? "00:00" : hhmm(schedule.end)} required />
        </label>
      </div>
      <p className="muted small">Fim antes do início passa da meia-noite (ex.: das 22:00 às 06:00). Só administradores mudam.</p>
      {state?.error && <div className="alert error small">{state.error}</div>}
      <button className="primary" disabled={pending}>
        {pending ? "Salvando…" : "Salvar expediente"}
      </button>
    </form>
  );
}

/** Rota do dia: escolher o dia e o horário, a régua do tempo, o resumo e as paradas. */
function RouteView({ deviceId }: { deviceId: string }) {
  const r = useRoute()!;
  const [loading, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const data = r.data;

  const load = (date: string | null) =>
    start(async () => {
      const res = await getDeviceRoute(deviceId, date);
      if ("error" in res) return setError(res.error);
      setError(null);
      // sem data: abre no dia mais recente com rota (ou hoje)
      if (!date) {
        const first = res.days[0]?.date ?? todayIso();
        const day = await getDeviceRoute(deviceId, first);
        if ("error" in day) return setError(day.error);
        return r.setData(day);
      }
      r.setData(res);
    });
  // ao abrir a aba: o dia mais recente com rota
  useEffect(() => {
    if (!r.data) load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, []);

  const days = data ? [...new Set([todayIso(), ...data.days.map((d) => d.date)])].sort().reverse() : [];
  const count = (d: string) => data?.days.find((x) => x.date === d)?.points ?? 0;
  const pts = r.visible;
  const cur = r.cursor !== null ? pts[r.cursor] : null;
  const dist = travelled(pts);
  const stopped = r.stops.reduce((a, s) => a + (s.to - s.from), 0);
  const span = pts.length > 1 ? pts[pts.length - 1][0] - pts[0][0] : 0;

  return (
    <div className="route-view">
      {error && <div className="alert error small">{error}</div>}
      <div className="route-controls">
        <label className="route-field">
          Dia
          <select value={data?.date ?? ""} onChange={(e) => load(e.target.value)} disabled={loading || !data}>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayName(d)}
                {d === todayIso() ? " (hoje)" : ""} · {count(d) ? `${count(d)} pontos` : "sem rota"}
              </option>
            ))}
          </select>
        </label>
        <label className="route-field">
          Das
          <input type="time" value={hhmm(r.from)} onChange={(e) => e.target.value && r.setRange(toMin(e.target.value), r.to)} disabled={!data?.points?.length} />
        </label>
        <label className="route-field">
          Às
          <input type="time" value={hhmm(r.to)} onChange={(e) => e.target.value && r.setRange(r.from, toMin(e.target.value))} disabled={!data?.points?.length} />
        </label>
      </div>

      {loading && <p className="device-empty">Carregando a rota…</p>}
      {!loading && data && !pts.length && (
        <p className="device-empty">
          {data.points?.length ? "Nenhum ponto nesse horário." : "Nenhum ponto nesse dia. O celular grava só no expediente, com o app 0.5.11 ou mais novo e a localização ligada."}
        </p>
      )}
      {!loading && pts.length > 0 && (
        <>
          <dl className="route-stats">
            <div>
              <dt>Distância</dt>
              <dd>{km(dist)}</dd>
            </div>
            <div>
              <dt>Período</dt>
              <dd>
                {clock(pts[0][0])}–{clock(pts[pts.length - 1][0])}
              </dd>
            </div>
            <div>
              <dt>Parado</dt>
              <dd>{stopped ? duration(stopped) : "—"}</dd>
            </div>
            <div>
              <dt>Em movimento</dt>
              <dd>{span ? duration(Math.max(0, span - stopped)) : "—"}</dd>
            </div>
          </dl>
          <div className="route-scrub">
            <label className="route-scrub-label" htmlFor="route-scrub">
              {cur ? (
                <>
                  <strong>{clock(cur[0])}</strong>
                  {cur[4] !== null && cur[4] > 0.5 ? ` · ${Math.round(cur[4] * 3.6)} km/h` : " · parado"}
                  {cur[3] !== null ? ` · ± ${Math.round(cur[3])} m` : ""}
                </>
              ) : (
                "Arraste para ver onde o celular estava em cada minuto"
              )}
            </label>
            <input
              id="route-scrub"
              type="range"
              min={0}
              max={pts.length - 1}
              value={r.cursor ?? 0}
              onChange={(e) => r.setCursor(Number(e.target.value))}
              aria-valuetext={cur ? clock(cur[0]) : undefined}
            />
          </div>
          {r.stops.length > 0 && (
            <div className="route-stops">
              <h3 className="device-sub">Paradas de 5 min ou mais</h3>
              <ol>
                {r.stops.map((s, i) => (
                  <li key={s.from}>
                    <button
                      type="button"
                      className="route-stop"
                      onClick={() => {
                        r.setCursor(pts.findIndex((p) => p[0] >= s.from));
                        r.focusAt(s.lat, s.lon);
                      }}
                    >
                      <span className="route-stop-n">{i + 1}</span>
                      <span>
                        {clock(s.from)}–{clock(s.to)}
                      </span>
                      <span className="muted">{duration(s.to - s.from)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
      {data && (
        <div className="route-foot">
          <span className="muted">Grava: {scheduleText(data.schedule)}</span>
          <button type="button" className="link-button" onClick={() => setEditing(true)}>
            <Settings2 size={14} strokeWidth={1.75} aria-hidden /> Alterar
          </button>
        </div>
      )}
      {data && (
        <Drawer open={editing} onClose={() => setEditing(false)} title="Expediente da rota" subtitle="Todos os celulares da empresa">
          <ScheduleForm
            key={JSON.stringify(data.schedule)}
            schedule={data.schedule}
            onSaved={() => {
              setEditing(false);
              load(data.date);
            }}
          />
        </Drawer>
      )}
    </div>
  );
}

const toMin = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};

/**
 * Card da posição sobre o mapa. Celulares têm duas abas: Agora (a última posição) e Rota (o histórico do dia, desenhado
 * no mapa do fundo). Coletores ficam só com a última posição.
 */
export function LocationPanel({ deviceId, location, enabled, routes, hasMap }: { deviceId: string; location: Loc | null; enabled: boolean; routes: boolean; hasMap: boolean }) {
  const r = useRoute();
  const mode = routes && r ? r.mode : "now";
  return (
    <section className={`card device-card device-loc-card${hasMap ? "" : " no-map"}${mode === "route" ? " route" : ""}`} aria-label={mode === "route" ? "Rota" : "Última posição"}>
      <div className="loc-head">
        <h2 className="loc-title">{mode === "route" ? "Rota" : "Última posição"}</h2>
        {routes && r && (
          <div className="segmented loc-modes" role="group" aria-label="O que mostrar no mapa">
            <button type="button" className={mode === "now" ? "on" : undefined} aria-pressed={mode === "now"} onClick={() => r.setMode("now")}>
              <MapPin size={14} strokeWidth={1.75} aria-hidden /> Agora
            </button>
            <button type="button" className={mode === "route" ? "on" : undefined} aria-pressed={mode === "route"} onClick={() => r.setMode("route")}>
              <RouteIcon size={14} strokeWidth={1.75} aria-hidden /> Rota
            </button>
          </div>
        )}
      </div>
      {mode === "route" ? <RouteView deviceId={deviceId} /> : <NowView location={location} enabled={enabled} />}
    </section>
  );
}
