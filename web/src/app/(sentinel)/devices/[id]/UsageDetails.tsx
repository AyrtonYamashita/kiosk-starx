"use client";

import { useState } from "react";
import { Button, Modal, Segmented, Table, Td, Th, Tr } from "@/ds";
import type { DataUsage } from "@/lib/api";
import { ago, dataSize } from "@/lib/format";
import type { LineView } from "./simLines";
import s from "./device.module.css";

const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const weekday = (d: string) =>
  new Date(`${d}T12:00:00Z`)
    .toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" })
    .replace(".", "");

/** Totais de hoje e do mês, separados em dados móveis e Wi-Fi. */
export function usageTotals(usage: DataUsage) {
  const today = usage.days[usage.days.length - 1];
  const monthKey = usage.today.slice(0, 7);
  const month = usage.days
    .filter((d) => d.d.startsWith(monthKey))
    .reduce((a, d) => ({ m: a.m + d.m, w: a.w + d.w }), { m: 0, w: 0 });
  return { today: { m: today?.m ?? 0, w: today?.w ?? 0 }, month };
}

/**
 * Consumo de dados em detalhe (app 0.5.11+, com controle total): hoje e no mês, os apps que mais gastaram e os 31
 * dias em tabela. Medido pelo próprio Android (como em Configurações, Uso de dados). Com dois chips (app 0.5.12+),
 * filtra por linha: aí só os dados móveis daquele chip (o Android não separa o Wi-Fi nem os apps por chip).
 */
export function UsageDetails({
  usage,
  lines = [],
  initialSlot = null,
}: {
  usage: DataUsage;
  lines?: LineView[];
  /** chip que abre filtrado (o que a ficha mostrava) */
  initialSlot?: number | null;
}) {
  const perSim =
    lines.length > 1
      ? lines.filter((l) =>
          usage.sims?.some((x) => x.slot === l.slot && x.days.length),
        )
      : [];
  const [pick, setPick] = useState<string>("all");
  const slot = pick === "all" ? null : Number(pick);
  const sim =
    slot === null ? null : (usage.sims?.find((x) => x.slot === slot) ?? null);
  const all = usageTotals(usage);
  const monthKey = usage.today.slice(0, 7);
  const today = sim
    ? { m: sim.days[sim.days.length - 1]?.m ?? 0, w: null }
    : all.today;
  const month = sim
    ? {
        m: sim.days
          .filter((x) => x.d.startsWith(monthKey))
          .reduce((a, x) => a + x.m, 0),
        w: null,
      }
    : all.month;
  const days: { d: string; m: number; w: number | null }[] = sim
    ? sim.days.map((x) => ({ ...x, w: null }))
    : usage.days;
  const wifi = (v: number | null) =>
    v === null ? <span className={s.muted}>—</span> : dataSize(v);
  return (
    <Modal
      size="lg"
      title="Consumo de dados"
      description={`Medido pelo próprio Android, como em Configurações, Uso de dados. Atualizado ${ago(new Date(usage.at).toISOString())}.`}
      onOpenChange={(o) => {
        if (o)
          setPick(
            initialSlot !== null && perSim.some((l) => l.slot === initialSlot)
              ? String(initialSlot)
              : "all",
          );
      }}
      trigger={
        <Button
          variant="tertiary"
          size="sm"
          iconOnly
          icon="seta-direita"
          label="Ver o consumo por dia"
          className={s.detailIcon}
        />
      }
    >
      <div className={s.usage}>
        {perSim.length > 1 && (
          <Segmented
            label="Linha"
            size="sm"
            value={pick}
            onChange={setPick}
            options={[
              { value: "all", label: "Todas" },
              ...perSim.map((l) => ({
                value: String(l.slot),
                label: `Chip ${l.slot + 1}${(l.number ?? l.simNumber) ? ` · ${l.number ?? l.simNumber}` : l.carrier ? ` · ${l.carrier}` : ""}`,
              })),
            ]}
          />
        )}
        <Table caption="Consumo de hoje e do mês" density="compact">
          <thead>
            <tr>
              <Th />
              <Th num>Dados móveis</Th>
              <Th num>Wi-Fi</Th>
            </tr>
          </thead>
          <tbody>
            <Tr>
              <Td strong>Hoje</Td>
              <Td num mono>
                {dataSize(today.m)}
              </Td>
              <Td num mono>
                {wifi(today.w)}
              </Td>
            </Tr>
            <Tr>
              <Td strong>Este mês</Td>
              <Td num mono>
                {dataSize(month.m)}
              </Td>
              <Td num mono>
                {wifi(month.w)}
              </Td>
            </Tr>
          </tbody>
        </Table>

        {sim && (
          <p className={s.hint}>
            Por chip, o Android separa só os dados móveis: o Wi-Fi e os apps
            ficam em Todas.
          </p>
        )}
        {!sim && usage.apps.length > 0 && (
          <>
            <h3 className={s.sectionTitle}>Apps que mais gastaram no mês</h3>
            <Table caption="Apps que mais gastaram no mês" density="compact">
              <thead>
                <tr>
                  <Th>App</Th>
                  <Th num>Dados móveis</Th>
                  <Th num>Wi-Fi</Th>
                </tr>
              </thead>
              <tbody>
                {usage.apps.map((a) => (
                  <Tr key={a.pkg ?? a.label}>
                    <Td truncate title={a.pkg ?? undefined}>
                      {a.label}
                    </Td>
                    <Td num mono>
                      {dataSize(a.m)}
                    </Td>
                    <Td num mono>
                      {dataSize(a.w)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </>
        )}

        <h3 className={s.sectionTitle}>Por dia</h3>
        <Table
          caption={`Consumo nos últimos ${days.length} dias`}
          density="compact"
        >
          <thead>
            <tr>
              <Th>Dia</Th>
              <Th num>Dados móveis</Th>
              <Th num>Wi-Fi</Th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <Tr key={d.d}>
                <Td>
                  {weekday(d.d)}, {dayLabel(d.d)}
                </Td>
                <Td num mono>
                  {dataSize(d.m)}
                </Td>
                <Td num mono>
                  {wifi(d.w)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
    </Modal>
  );
}
