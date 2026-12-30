"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  Button,
  Checkbox,
  ChoiceGroup,
  DetailRow,
  DetailSection,
  Drawer,
  EmptyState,
  Field,
  Icon,
  TimeSelect,
  Select,
  Skeleton,
  Switch,
} from "@/ds";
import { getDeviceRoute, setRouteSchedule } from "@/lib/actions";
import type { DeviceRoute, RouteSchedule } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { useRun } from "./DeviceForms";
import {
  clock,
  dayLabel,
  dayOption,
  duration,
  hhmm,
  km,
  scheduleText,
  todayIso,
  trips,
  type Trip,
} from "./routeMath";
import s from "./device.module.css";

export type Loc = {
  lat: number;
  lon: number;
  accuracyM: number | null;
  provider: string | null;
  at: string;
};

/** Última posição: coordenadas, precisão, fonte e idade, com o atalho para o Google Maps. */
function NowView({
  location,
  enabled,
  deviceOff,
}: {
  location: Loc | null;
  enabled: boolean;
  deviceOff: boolean;
}) {
  if (!enabled)
    return (
      <EmptyState icon="localizacao" title="Localização desligada">
        O perfil deste aparelho não manda a localização ao painel (Segurança,
        Enviar a localização ao painel).
      </EmptyState>
    );
  const hasPos = !!location && typeof location.lat === "number";
  if (deviceOff)
    return (
      <EmptyState icon="localizacao" title="Localização desligada no aparelho">
        A chave de localização do Android está desligada e o app não conseguiu
        religar.{" "}
        {hasPos ? (
          <>
            A última posição é de{" "}
            <span title={dateTime(location!.at)} suppressHydrationWarning>
              {ago(location!.at)}
            </span>
            .
          </>
        ) : (
          "Ainda não há posição deste aparelho."
        )}
      </EmptyState>
    );
  if (!hasPos || !location)
    return (
      <EmptyState icon="localizacao" title="Ainda sem posição">
        O aparelho precisa do app 0.4.4 ou mais novo e da localização ligada.
      </EmptyState>
    );
  const provider =
    location.provider === "gps"
      ? "GPS"
      : location.provider === "network"
        ? "Rede"
        : (location.provider ?? "—");
  return (
    <DetailSection>
      <DetailRow label="Coordenadas" mono>
        {location.lat.toFixed(6)}, {location.lon.toFixed(6)}
      </DetailRow>
      <DetailRow label="Precisão" mono>
        {location.accuracyM !== null
          ? `± ${Math.round(location.accuracyM)} m`
          : "—"}
      </DetailRow>
      <DetailRow label="Fonte">{provider}</DetailRow>
      <DetailRow label="Atualizada">
        <span title={dateTime(location.at)} suppressHydrationWarning>
          {ago(location.at)}
        </span>
      </DetailRow>
      <DetailRow label="Mapa">
        <a
          href={`https://www.google.com/maps?q=${location.lat},${location.lon}`}
          target="_blank"
          rel="noreferrer"
          className={s.link}
        >
          Abrir no Google Maps
        </a>
      </DetailRow>
    </DetailSection>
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

/** Expediente da gravação (vale para todos os celulares da empresa; só administradores mudam). */
function ScheduleDrawer({
  schedule,
  onSaved,
}: {
  schedule: RouteSchedule;
  onSaved: () => void;
}) {
  const { run, busy } = useRun();
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(schedule.on);
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setOn(schedule.on);
      }}
      title="Expediente da gravação"
      description="Vale para todos os celulares da empresa."
      trigger={
        <Button variant="tertiary" size="sm" icon="relogio">
          Alterar
        </Button>
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button type="submit" form="route-schedule" loading={busy}>
            Salvar expediente
          </Button>
        </>
      }
    >
      <form
        id="route-schedule"
        className={s.scheduleForm}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const ok = await run(
            setRouteSchedule,
            {
              on: on ? "1" : "0",
              days: f.getAll("days").map(String),
              start: String(f.get("start") ?? ""),
              end: String(f.get("end") ?? ""),
            },
            { title: "Expediente salvo" },
          );
          if (ok) {
            setOpen(false);
            onSaved();
          }
        }}
      >
        <p className={s.hint}>
          O app grava por onde o celular passa só nesse horário, no fuso da
          operação. Fora dele, o painel fica só com a última posição. Os pontos
          são apagados depois de 30 dias.
        </p>
        <Switch
          label="Gravar o histórico de trajetos"
          hint="Coletores não gravam."
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
        />
        <ChoiceGroup legend="Dias" row>
          {WEEKDAYS.map(([d, label]) => (
            <Checkbox
              key={d}
              name="days"
              value={d}
              label={label}
              defaultChecked={schedule.days.includes(d)}
              disabled={!on}
            />
          ))}
        </ChoiceGroup>
        <div className={s.scheduleHours}>
          <Field label="Das">
            <TimeSelect name="start" defaultValue={hhmm(schedule.start)} disabled={!on} />
          </Field>
          <Field label="Às">
            <TimeSelect name="end" defaultValue={schedule.end === 1440 ? "00:00" : hhmm(schedule.end)} disabled={!on} />
          </Field>
        </div>
        <p className={s.hint}>
          Fim antes do início passa da meia-noite (das 22:00 às 06:00, por
          exemplo). Só administradores mudam.
        </p>
      </form>
    </Drawer>
  );
}

/** Histórico de trajetos (celulares): o dia, os trajetos com horário, distância e duração; tocar desenha no mapa. */
function TripsView({
  deviceId,
  trip,
  onTrip,
}: {
  deviceId: string;
  trip: Trip | null;
  onTrip: (t: Trip | null) => void;
}) {
  const [data, setData] = useState<DeviceRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, start] = useTransition();

  const load = (date: string | null) =>
    start(async () => {
      const res = await getDeviceRoute(deviceId, date);
      if ("error" in res) return setError(res.error);
      setError(null);
      // sem data: abre no dia mais recente com registro (ou hoje)
      if (!date) {
        const day = await getDeviceRoute(
          deviceId,
          res.days[0]?.date ?? todayIso(),
        );
        if ("error" in day) return setError(day.error);
        return setData(day);
      }
      setData(res);
    });
  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a aba
  }, []);

  const list = useMemo(() => trips(data?.points ?? []), [data]);
  const days = data
    ? [...new Set([todayIso(), ...data.days.map((d) => d.date)])]
        .sort()
        .reverse()
    : [];
  const date = data?.date ?? todayIso();

  return (
    <div className={s.trips}>
      <div className={s.sectionHead}>
        <h2 className={s.sectionTitle}>Histórico de trajetos</h2>
        {trip && (
          <Button variant="tertiary" size="sm" onClick={() => onTrip(null)}>
            Limpar seleção
          </Button>
        )}
      </div>
      {error && (
        <p className={s.warnNote} role="alert">
          {error}
        </p>
      )}
      {data && (
        <Field label="Dia">
          <Select
            value={date}
            onChange={(e) => {
              onTrip(null);
              load(e.target.value);
            }}
            disabled={loading}
          >
            {days.map((d) => {
              const n = data.days.find((x) => x.date === d)?.points ?? 0;
              return (
                <option key={d} value={d}>
                  {dayOption(d)}
                  {n ? "" : ", sem registro"}
                </option>
              );
            })}
          </Select>
        </Field>
      )}
      {loading || !data ? (
        <div className={s.tripSkeleton} aria-label="Carregando os trajetos">
          <Skeleton height={72} />
          <Skeleton height={72} />
        </div>
      ) : !data.points?.length ? (
        <p className={s.hint}>
          Nenhum registro neste dia. O celular grava só no expediente, com o app
          0.5.11 ou mais novo e a localização ligada.
        </p>
      ) : !list.length ? (
        <p className={s.hint}>
          Sem deslocamentos neste dia: o celular ficou parado.
        </p>
      ) : (
        <>
          {!trip && (
            <p className={s.hint}>
              Toque num trajeto para ver o caminho no mapa.
            </p>
          )}
          <ul className={s.tripList}>
            {list.map((t) => {
              const on = trip?.from === t.from;
              return (
                <li key={t.from}>
                  <button
                    type="button"
                    className={s.trip}
                    aria-pressed={on}
                    onClick={() => onTrip(on ? null : t)}
                  >
                    <span className={s.tripTitle}>
                      {dayLabel(date)}, {clock(t.from)} a {clock(t.to)}
                    </span>
                    <span className={s.tripMeta}>
                      <Icon name="rota" size={14} />
                      <span>{km(t.distanceM)}</span>
                      <span>{duration(t.to - t.from)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {data && (
        <div className={s.scheduleRow}>
          <span>
            <span className={s.muted}>Gravação: </span>
            {scheduleText(data.schedule)}
          </span>
          <ScheduleDrawer
            key={JSON.stringify(data.schedule)}
            schedule={data.schedule}
            onSaved={() => load(date)}
          />
        </div>
      )}
    </div>
  );
}

/** Aba Localização: a posição atual e, nos celulares com mapa, o histórico de trajetos. */
export function LocationTab({
  deviceId,
  location,
  enabled,
  deviceOff = false,
  routes,
  trip,
  onTrip,
}: {
  deviceId: string;
  location: Loc | null;
  enabled: boolean;
  deviceOff?: boolean;
  routes: boolean;
  trip: Trip | null;
  onTrip: (t: Trip | null) => void;
}) {
  return (
    <>
      {routes && <TripsView deviceId={deviceId} trip={trip} onTrip={onTrip} />}
      <section className={s.section} aria-labelledby="loc-title">
        <h2 id="loc-title" className={s.sectionTitle}>
          Posição atual
        </h2>
        <NowView location={location} enabled={enabled} deviceOff={deviceOff} />
      </section>
    </>
  );
}
