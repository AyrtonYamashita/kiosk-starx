import { revokeSession } from "@/lib/actions";
import type { SessionInfo } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { ConfirmForm } from "@/components/ConfirmForm";

/** Navegador e sistema, a partir do user agent (resumo legível). */
function device(ua: string | null): string {
  if (!ua) return "—";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} · ${os}` : browser;
}

export function SessionsTable({ sessions, showUser = false }: { sessions: SessionInfo[]; showUser?: boolean }) {
  if (sessions.length === 0) return <p className="muted small empty-pad">Nenhuma sessão ativa.</p>;
  return (
    <div className="table-wrap">
      <table className="gt sessions-gt" style={(showUser ? { "--cols": "minmax(0,1.3fr) minmax(0,1fr) 150px 140px 220px 130px", "--gap": "16px", "--row": "69px" } : { "--cols": "minmax(0,1fr) 150px 140px 220px 130px", "--gap": "16px", "--row": "69px" }) as React.CSSProperties}>
        <thead>
          <tr>
            {showUser && <th>Usuário</th>}
            <th>Dispositivo</th>
            <th>IP</th>
            <th className="hide-sm">Iniciada em</th>
            <th>Última atividade</th>
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id}>
              {showUser && <td className="strong5">{s.username}</td>}
              <td className="soft">{device(s.userAgent)}</td>
              <td className="mono13">{s.ip ?? "—"}</td>
              <td className="hide-sm soft num">{dateTime(s.createdAt)}</td>
              <td>
                {ago(s.lastUsedAt)} {s.current && <span className="badge blue">Esta sessão</span>}
              </td>
              <td className="end">
                {s.current ? (
                  <span className="muted" aria-label="Sessão atual">—</span>
                ) : (
                  <ConfirmForm
                    action={revokeSession}
                    confirm={{ title: "Encerrar esta sessão?", message: `${showUser ? `${s.username}: ` : ""}${device(s.userAgent)}, IP ${s.ip ?? "?"}. Quem estiver nela precisa entrar de novo.`, confirmLabel: "Encerrar", danger: true }}
                  >
                    <input type="hidden" name="id" value={s.id} />
                    <button>Encerrar</button>
                  </ConfirmForm>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
