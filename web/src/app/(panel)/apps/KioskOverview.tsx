import { CircleCheck, FlaskConical } from "lucide-react";
import type { Releases } from "@/lib/api";
import { TZ } from "@/lib/format";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const mb = (n: number) => `${(n / 1_048_576).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/**
 * App do kiosk como no canvas "Apps": a versão atual em destaque (notas, coletores nela, % atualizados, piloto) e a
 * tabela de todas as versões (Atual e Piloto marcadas, o que mudou, coletores em uso e em piloto).
 */
export function KioskOverview({ data }: { data: Releases }) {
  const k = data.kiosk;
  const current = k.versions.find((v) => v.versionCode === k.all) ?? null;
  const pilot = k.pilot !== null && k.pilot !== k.all ? (k.versions.find((v) => v.versionCode === k.pilot) ?? null) : null;
  const total = data.devices.length;
  const onCurrent = current?.devices ?? 0;
  const pilots = data.devices.filter((d) => d.pilot).length;
  const updated = total ? Math.round((onCurrent / total) * 100) : 0;

  return (
    <>
      <section className="stack" style={{ gap: 10 }}>
        <h2 className="section-title">Versão atual</h2>
        {current ? (
          <div className="card version-hero">
            <div className="version-hero-head">
              <span className="version-hero-name">v{current.versionName}</span>
              <span className="state good">
                <CircleCheck size={16} strokeWidth={2} aria-hidden /> Atual
              </span>
              <span className="spacer" />
              <span className="muted small">
                Publicada em {day(current.uploadedAt)} · {mb(current.sizeBytes)}
              </span>
            </div>
            {current.notes.length > 0 && (
              <ul className="version-notes">
                {current.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            <dl className="version-stats">
              <div>
                <dt>Coletores nesta versão</dt>
                <dd>
                  {onCurrent} de {total}
                </dd>
              </div>
              <div>
                <dt>Atualizados</dt>
                <dd>{updated}%</dd>
              </div>
              <div>
                <dt>Em piloto{pilot ? ` (v${pilot.versionName})` : ""}</dt>
                <dd className="version-pilot">
                  <FlaskConical size={16} strokeWidth={1.75} aria-hidden /> {pilots} em piloto
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="card muted">Nenhuma versão publicada para todos ainda.</div>
        )}
      </section>

      <section className="stack" style={{ gap: 10 }}>
        <div className="section-head">
          <h2 className="section-title">Todas as versões</h2>
          <span className="muted small">
            {k.versions.length} {k.versions.length === 1 ? "versão" : "versões"}
          </span>
        </div>
        <div className="card list-card">
          <div className="table-wrap">
            <table className="dev-table versions-table">
              <thead>
                <tr>
                  <th>Versão</th>
                  <th>Publicada</th>
                  <th>Tamanho</th>
                  <th>O que mudou</th>
                  <th className="r">Em uso</th>
                  <th>Piloto</th>
                </tr>
              </thead>
              <tbody>
                {k.versions.map((v) => {
                  const isCurrent = v.versionCode === k.all;
                  const isPilot = v.versionCode === k.pilot && !isCurrent;
                  return (
                    <tr key={v.versionCode} className={isCurrent ? "selected" : undefined}>
                      <td>
                        <span className="version-cell">
                          <span className={`mono${isCurrent ? " strong" : ""}`}>v{v.versionName}</span>
                          {isCurrent && (
                            <span className="badge ok">
                              <CircleCheck size={13} strokeWidth={2} aria-hidden /> Atual
                            </span>
                          )}
                          {isPilot && (
                            <span className="badge blue">
                              <FlaskConical size={13} strokeWidth={2} aria-hidden /> Piloto
                            </span>
                          )}
                        </span>
                      </td>
                      <td>{day(v.uploadedAt)}</td>
                      <td>{mb(v.sizeBytes)}</td>
                      <td className="version-notes-cell">{v.notes.length ? v.notes.join(" ") : <span className="muted">Sem notas no APK.</span>}</td>
                      <td className="r mono">{v.devices || "—"}</td>
                      <td>
                        {isPilot ? (
                          <span className="version-pilot">
                            <FlaskConical size={16} strokeWidth={1.75} aria-hidden /> {pilots} em piloto
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
