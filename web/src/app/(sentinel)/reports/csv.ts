import type { OpsReport } from "@/lib/api";
import { fHour } from "./fmt";

/*
  Exportar em CSV (Excel em português): separador ";", vírgula decimal e BOM para os acentos. Um arquivo com as
  seções da tela, uma depois da outra, com os mesmos números (nada recalculado aqui).
*/

const num = (v: number | null | undefined, digits = 1) =>
  v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: false });
const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function reportCsv(r: OpsReport, range: string): string {
  const out: unknown[][] = [];
  const sec = (title: string, head: string[], rows: unknown[][]) => {
    out.push([title], head, ...rows, []);
  };
  const c = r.summary.current;
  const p = r.summary.previous;
  out.push(["Relatórios", range, r.branch ?? "Todas as unidades"], []);
  sec(
    "Resumo do período",
    ["Indicador", "Período", `${r.period.days} dias antes`],
    [
      ["Cargas iniciadas", c.started, p.started],
      ["Cargas concluídas", c.concluded, p.concluded],
      ["Volumes bipados", c.volumes, p.volumes],
      ["Tempo médio por carga (min)", num(c.avgLoadSec == null ? null : c.avgLoadSec / 60), num(p.avgLoadSec == null ? null : p.avgLoadSec / 60)],
      ["Cargas com erro (%)", num(c.errorLoadsPct), num(p.errorLoadsPct)],
      ["Bipagens sem erro (%)", num(c.okScansPct), num(p.okScansPct)],
    ],
  );
  sec(
    "Tempo de operação por colaborador",
    ["Colaborador", "Cargas", "Concluídas", "Tempo médio por carga (min)", "Volumes", "Volumes/hora", "Entre bipagens (s)", "Erros", "Erros (%)"],
    r.collaborators.map((x) => [
      x.user,
      x.operations,
      x.concluded,
      num(x.avgLoadSec == null ? null : x.avgLoadSec / 60),
      x.volumes,
      num(x.volumesPerHour, 0),
      num(x.avgIntervalSec),
      x.scanErrors,
      num(x.errorPct),
    ]),
  );
  sec("Erros mais comuns", ["Mensagem do SSW", "Erros", "% do total"], r.errors.top.map((e) => [e.message, e.count, num(r.errors.total ? (e.count / r.errors.total) * 100 : null)]));
  sec("Cargas com erro por semana", ["Semana (início)", "Cargas iniciadas", "Com erro", "%"], r.errors.weekly.map((w) => [w.week, w.started, w.withErrors, num(w.started ? (w.withErrors / w.started) * 100 : null)]));
  sec("Unidades com mais erros de bipagem", ["Unidade", "Erros", "Taxa (%)"], r.units.map((u) => [u.branch ?? "Sem unidade", u.errors, num(u.errorPct)]));
  sec(
    "Tempo médio por turno",
    ["Turno", "Horário", "Cargas concluídas", "Tempo médio (min)"],
    r.shifts.map((s) => [s.name, `${fHour(s.start)} às ${fHour(s.end)}`, s.loads, num(s.avgLoadSec == null ? null : s.avgLoadSec / 60)]),
  );
  sec("Por que as cargas pararam", ["Motivo", "Cargas"], r.stops.reasons.map((s) => [s.label, s.count]));
  sec(
    "Coletores com mais erros",
    ["Coletor", "Versão do app", "Versão antiga", "Erros", "Taxa (%)"],
    r.devices.map((d) => [d.name, d.appVersion ?? "", d.outdated == null ? "" : d.outdated ? "sim" : "não", d.errors, num(d.errorPct)]),
  );
  sec("Movimento por hora do dia (volumes)", ["Dia", ...Array.from({ length: 24 }, (_, h) => `${h}h`)], r.heatmap.map((row, d) => [DAYS[d], ...row]));
  return "﻿" + out.map((row) => row.map(cell).join(";")).join("\r\n");
}
