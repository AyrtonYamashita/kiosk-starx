"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import type { ReportCollaborator } from "@/lib/api";
import { fInt, fMin, fPct, fSec, initials } from "./fmt";

type Key = "user" | "operations" | "avgLoadSec" | "volumesPerHour" | "avgIntervalSec" | "errorPct";
const COLS: { key: Key; label: string; right?: boolean }[] = [
  { key: "user", label: "Colaborador" },
  { key: "operations", label: "Cargas", right: true },
  { key: "avgLoadSec", label: "Tempo médio por carga · vs. média" },
  { key: "volumesPerHour", label: "Volumes/hora", right: true },
  { key: "avgIntervalSec", label: "Entre bipagens", right: true },
  { key: "errorPct", label: "Erros", right: true },
];
const PAGE = 10;

/** Diferença para a média da equipe: abaixo da média é melhor (seta para baixo, verde), sempre com texto. */
function Diff({ sec, avg }: { sec: number | null; avg: number | null }) {
  if (sec == null || avg == null) return <span className="rp-diff" />;
  const d = Math.round((sec - avg) / 60);
  if (d === 0)
    return (
      <span className="rp-diff flat" title="na média da equipe">
        na média
      </span>
    );
  const Icon = d < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={`rp-diff ${d < 0 ? "good" : "bad"}`} title={`${Math.abs(d)} min ${d < 0 ? "abaixo" : "acima"} da média da equipe`}>
      <Icon size={14} strokeWidth={2} aria-hidden />
      {Math.abs(d)} min
      <span className="sr-only"> {d < 0 ? "abaixo" : "acima"} da média</span>
    </span>
  );
}

/** Tabela por colaborador, do mais rápido ao mais lento; o cabeçalho ordena (clique de novo inverte). No celular vira lista. */
export function CollabTable({ rows, teamAvgSec }: { rows: ReportCollaborator[]; teamAvgSec: number | null }) {
  const [sort, setSort] = useState<{ key: Key; asc: boolean }>({ key: "avgLoadSec", asc: true });
  const [all, setAll] = useState(false);
  const val = (c: ReportCollaborator, k: Key) => (k === "user" ? c.user : c[k]);
  const sorted = [...rows].sort((a, b) => {
    const x = val(a, sort.key);
    const y = val(b, sort.key);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : (x as number) - (y as number);
    return sort.asc ? c : -c;
  });
  const list = all ? sorted : sorted.slice(0, PAGE);
  const max = Math.max(1, ...rows.map((r) => r.avgLoadSec ?? 0));
  const click = (key: Key) => setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: key === "user" || key === "avgLoadSec" || key === "avgIntervalSec" || key === "errorPct" }));
  const order =
    sort.key === "avgLoadSec" ? (sort.asc ? "do mais rápido ao mais lento" : "do mais lento ao mais rápido") : `por ${COLS.find((c) => c.key === sort.key)!.label.toLowerCase()}`;

  if (!rows.length) return <div className="rp-card rp-pad rp-note">Nenhum colaborador com carga no período.</div>;

  return (
    <div className="rp-card rp-table">
      <table aria-label="Tempo de operação por colaborador">
        <thead>
          <tr>
            {COLS.map((c) => (
              <th key={c.key} className={c.right ? "r" : undefined} aria-sort={sort.key === c.key ? (sort.asc ? "ascending" : "descending") : "none"}>
                <button type="button" onClick={() => click(c.key)}>
                  {c.label}
                  {sort.key === c.key && (sort.asc ? <ChevronUp size={14} strokeWidth={2} aria-hidden /> : <ChevronDown size={14} strokeWidth={2} aria-hidden />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.user}>
              <td>
                <span className="rp-who">
                  <span className="rp-avatar" aria-hidden>
                    {initials(c.user)}
                  </span>
                  <span className="rp-who-name">{c.user}</span>
                </span>
              </td>
              <td className="r num">
                {fInt(c.operations)}
                <span className="rp-m"> cargas</span>
              </td>
              <td>
                <span className="rp-time">
                  <span className="rp-track" aria-hidden>
                    <span style={{ width: `${((c.avgLoadSec ?? 0) / max) * 100}%` }} />
                  </span>
                  <span className="rp-time-v num">{c.avgLoadSec == null ? "—" : `${fMin(c.avgLoadSec)} min`}</span>
                  <Diff sec={c.avgLoadSec} avg={teamAvgSec} />
                </span>
              </td>
              <td className="r num">
                {c.volumesPerHour == null ? "—" : fInt(c.volumesPerHour)}
                <span className="rp-m"> vol./h</span>
              </td>
              <td className="r num">
                {c.avgIntervalSec == null ? "—" : `${fSec(c.avgIntervalSec)} s`}<span className="rp-m"> entre bip.</span>
              </td>
              <td className="r num">
                {c.errorPct == null ? "—" : `${fPct(c.errorPct)}%`}<span className="rp-m"> erros</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rp-table-foot">
        <span>
          {list.length} de {rows.length} colaboradores, {order}
          {rows.length > PAGE && (
            <button type="button" className="link-button" onClick={() => setAll((v) => !v)}>
              {all ? "Mostrar menos" : "Ver todos"}
            </button>
          )}
        </span>
        <span>Média da equipe: {fMin(teamAvgSec)} min por carga</span>
      </div>
    </div>
  );
}
