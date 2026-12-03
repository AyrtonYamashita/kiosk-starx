import Link from "@/components/Link";
import { ChevronLeft, ChevronRight, CircleCheck, FlaskConical } from "lucide-react";
import type { Releases } from "@/lib/api";
import { TZ } from "@/lib/format";

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const mb = (n: number) => `${(n / 1_048_576).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/**
 * App do kiosk como no canvas "Apps": a versão atual em destaque (notas, coletores nela, % atualizados, piloto) e a
 * tabela de todas as versões (Atual e Piloto marcadas, o que mudou, coletores em uso e em piloto).
 */
const PER = 5;

export function KioskOverview({ data, page = 1 }: { data: Releases; page?: number }) {
  const k = data.kiosk;
  const current = k.versions.find((v) => v.versionCode === k.all) ?? null;
  const pilot = k.pilot !== null && k.pilot !== k.all ? (k.versions.find((v) => v.versionCode === k.pilot) ?? null) : null;
  const total = data.devices.length;
  const onCurrent = current?.devices ?? 0;
  const pilots = data.devices.filter((d) => d.pilot).length;
  const updated = total ? Math.round((onCurrent / total) * 100) : 0;
  // tabela de versões: 5 por página (canvas "Apps")
  const pages = Math.max(1, Math.ceil(k.versions.length / PER));
  const pg = Math.min(pages, Math.max(1, page));
  const href = (n: number) => (n > 1 ? `/apps?vp=${n}` : "/apps");

  return (
    <>
      <section className="stack" style={{ gap: 10 }}>
        <h2 className="section-title">Versão atual</h2>
        {current ? (
          <div className="card version-hero">
            <div className="version-hero-head">
              <span className="version-hero-name">v{current.versionName}</span>
              <span className="tag good">
                <CircleCheck size={14} strokeWidth={2} aria-hidden /> Atual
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
            {/* celular: uma linha "198 de 214 coletores · 12 em piloto" (canvas "Mobile-apps") */}
            <div className="version-stats-m">
              <span>
                <strong>{onCurrent}</strong>
                <span className="muted"> de {total} coletores</span>
              </span>
              {pilots > 0 && (
                <span className="version-pilot">
                  <FlaskConical size={16} strokeWidth={1.75} aria-hidden /> {pilots} em piloto
                </span>
              )}
            </div>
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
          <h2 className="section-title">
            <span className="t-desk">Todas as versões</span>
            <span className="t-mob">Outras versões</span>
          </h2>
          <span className="muted small">
            {k.versions.length} {k.versions.length === 1 ? "versão" : "versões"}
          </span>
        </div>
        {/* celular: as outras versões em cards */}
        <ul className="versions-m">
          {k.versions
            .filter((v) => v.versionCode !== k.all)
            .slice(0, 6)
            .map((v) => {
              const isPilot = v.versionCode === k.pilot;
              return (
                <li key={v.versionCode}>
                  <div className="versions-m-head">
                    <span className="mono">v{v.versionName}</span>
                    {isPilot && (
                      <span className="tag blue">
                        <FlaskConical size={14} strokeWidth={2} aria-hidden /> Piloto
                      </span>
                    )}
                  </div>
                  {v.notes.length > 0 && <span className="versions-m-notes">{v.notes.join(" ")}</span>}
                  <div className="versions-m-foot">
                    <span>
                      {day(v.uploadedAt)} · {mb(v.sizeBytes)}
                    </span>
                    {isPilot && pilots > 0 ? (
                      <span className="version-pilot">
                        <FlaskConical size={14} strokeWidth={1.75} aria-hidden /> {pilots} em piloto
                      </span>
                    ) : v.devices ? (
                      <span>{v.devices} em uso</span>
                    ) : null}
                  </div>
                </li>
              );
            })}
        </ul>
        <div className="card list-card">
          <div className="table-wrap">
            <table className="gt versions-gt" style={{ "--cols": "150px 104px 80px minmax(0,1fr) 84px 130px", "--gap": "16px", "--row": "91px" } as React.CSSProperties}>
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
                {k.versions.slice((pg - 1) * PER, pg * PER).map((v) => {
                  const isCurrent = v.versionCode === k.all;
                  const isPilot = v.versionCode === k.pilot && !isCurrent;
                  return (
                    <tr key={v.versionCode} className={isCurrent ? "selected" : undefined}>
                      <td>
                        <span className="version-cell">
                          <span className={`mono${isCurrent ? " strong" : ""}`}>v{v.versionName}</span>
                          {isCurrent && (
                            <span className="tag good">
                              <CircleCheck size={14} strokeWidth={2} aria-hidden /> Atual
                            </span>
                          )}
                          {isPilot && (
                            <span className="tag blue">
                              <FlaskConical size={14} strokeWidth={2} aria-hidden /> Piloto
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="soft num">{day(v.uploadedAt)}</td>
                      <td className="soft num">{mb(v.sizeBytes)}</td>
                      <td className="version-notes-cell clamp2 soft">{v.notes.length ? v.notes.join(" ") : <span className="muted">Sem notas no APK.</span>}</td>
                      <td className="r num">{v.devices || "—"}</td>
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
          <div className="gt-foot gt-pager">
            <span>
              {k.versions.length === 0 ? 0 : (pg - 1) * PER + 1} a {Math.min(pg * PER, k.versions.length)} de {k.versions.length} {k.versions.length === 1 ? "versão" : "versões"}
            </span>
            <nav className="pager" aria-label="Páginas">
              {pg > 1 ? (
                <Link href={href(pg - 1)} scroll={false} className="button" aria-label="Página anterior">
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                </Link>
              ) : (
                <span className="button" aria-disabled="true">
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
                </span>
              )}
              <span className="pager-label">
                Página {pg} de {pages}
              </span>
              {pg < pages ? (
                <Link href={href(pg + 1)} scroll={false} className="button" aria-label="Próxima página">
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                </Link>
              ) : (
                <span className="button" aria-disabled="true">
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
                </span>
              )}
            </nav>
          </div>
        </div>
      </section>
    </>
  );
}
