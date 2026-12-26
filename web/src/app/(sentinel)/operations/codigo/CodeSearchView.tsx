"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Badge, Button, ButtonLink, EmptyState, ErrorState, Icon, PageHeader, SearchInput, Table, Td, Th, Tr, type IconName, type Tone } from "@/ds";
import type { OpsCodeHit } from "@/lib/api";
import { TZ } from "@/lib/format";
import { endLabel, fmtClock, fmtQty } from "@/lib/opsFormat";
import { clearRecent, remember, useRecent } from "./recent";
import s from "./codigo.module.css";

type Op = NonNullable<OpsCodeHit["operation"]>;
type Group = { key: string; op: Op | null; device: OpsCodeHit["device"]; hits: OpsCodeHit[] };

const HREF = "/operations/codigo";
const searchHref = (code: string) => `${HREF}?code=${encodeURIComponent(code)}`;

/** Estado de cada bipagem: ícone e texto (não só a cor). */
const KIND: Record<string, { label: string; tone: Tone; icon: IconName; msg: string }> = {
  lido: { label: "Lido", tone: "success", icon: "check", msg: "Volume lido com sucesso" },
  erro: { label: "Erro", tone: "danger", icon: "erro", msg: "Recusado pelo SSW" },
  outra: { label: "Outra carga", tone: "warning", icon: "alerta", msg: "Volume de outra carga" },
  nao_contou: { label: "Não contou", tone: "neutral", icon: "info", msg: "Bipado, mas não contou como lido" },
};
const kindOf = (k: string) => KIND[k] ?? { label: k, tone: "neutral" as Tone, icon: "info" as IconName, msg: "—" };

function statusOf(op: Op): { label: string; tone: Tone; icon: IconName } {
  if (!op.endedAt) return { label: "Em andamento", tone: "info", icon: "info" };
  if (op.endReason === "concluded") return { label: "Concluída", tone: "success", icon: "check" };
  const label = endLabel(op.endReason);
  return { label: label.charAt(0).toUpperCase() + label.slice(1), tone: op.endReason === "replaced" ? "neutral" : "warning", icon: "alerta" };
}

const dayTime = (iso: string) =>
  `${new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} ${fmtClock(iso)}`;
const shortDayTime = (iso: string) =>
  `${new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} ${new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })}`;

/** Como o código foi entendido (o mesmo critério da API: o CTRC é procurado nas mensagens de erro do SSW). */
function identify(code: string, hits: OpsCodeHit[]) {
  const n = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const viaCtrc = hits.some((h) => h.kind === "erro" && h.code !== code && /CTRC/i.test(h.error ?? ""));
  const viaCode = hits.some((h) => h.code.startsWith(code));
  if (/^\d{14}$/.test(code) && !viaCtrc) return "Identificado como código de volume, 14 dígitos";
  if (viaCtrc && !viaCode) return "Identificado como CTRC (encontrado nas mensagens de erro do SSW)";
  if (viaCtrc) return "Encontrado como código de volume e como CTRC";
  return /^[A-Z]*\d+$/.test(n) && n.length < 14 ? "Busca pelo começo do código do volume" : "Busca pelo código do volume";
}

export function CodeSearchView({ code, results, error }: { code: string; results: OpsCodeHit[] | null; error: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(code);
  const recent = useRecent();

  // guarda a busca feita (só neste navegador)
  useEffect(() => {
    if (code && results) remember(code);
  }, [code, results]);

  const submit = (v: string) => {
    const c = v.trim();
    if (c.length < 3) return;
    start(() => router.push(searchHref(c)));
  };

  // cargas em que o código apareceu, na ordem do resultado (mais recentes primeiro); bipagens sem carga ficam juntas
  const groups: Group[] = [];
  const byKey = new Map<string, Group>();
  for (const r of results ?? []) {
    const key = r.operation?.id ?? `sem-carga-${r.device.id}`;
    let g = byKey.get(key);
    if (!g) {
      g = { key, op: r.operation, device: r.device, hits: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.hits.push(r);
  }
  const loads = groups.filter((g) => g.op).length;

  return (
    <div className={s.page}>
      <PageHeader title="Consultar carga" subtitle="Pesquise por código de volume ou CTRC" />

      <form
        className={s.form}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
      >
        <SearchInput
          controlClassName={s.input}
          className={s.inputText}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Código do volume (14 dígitos) ou CTRC"
          aria-label="Código do volume ou CTRC"
          minLength={3}
          maxLength={80}
          autoFocus={!code}
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
        />
        <Button type="submit" variant="primary" className={s.submit} disabled={value.trim().length < 3} loading={pending}>
          Consultar
        </Button>
      </form>

      {!code && (
        <section className={s.recent} aria-labelledby="buscas-recentes">
          <div className={s.recentHead}>
            <h2 id="buscas-recentes" className={s.recentTitle}>
              Buscas recentes
            </h2>
            <span className={s.recentNote}>
              <span className={s.wide}>Ficam salvas </span>só neste aparelho
            </span>
            {recent.length > 0 && (
              <Button variant="tertiary" size="sm" className={s.clear} onClick={clearRecent}>
                Limpar<span className={s.wide}> buscas</span>
              </Button>
            )}
          </div>
          {recent.length === 0 ? (
            <p className={s.recentEmpty}>Nenhuma busca recente neste aparelho.</p>
          ) : (
            <ul className={s.recentList}>
              {recent.map((r) => (
                <li key={r.code}>
                  <Link href={searchHref(r.code)} className={s.recentItem} aria-label={`Consultar ${r.code} de novo`}>
                    <Icon name="buscar" size={14} />
                    <span>{r.code}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {code && error && (
        <ErrorState title="Não foi possível consultar" action={<Button variant="secondary" onClick={() => router.refresh()}>Tentar de novo</Button>}>
          {error}
        </ErrorState>
      )}

      {code && results && results.length === 0 && (
        <EmptyState icon="buscar" title="Nada encontrado para este código">
          Confira os 14 dígitos do volume ou o número do CTRC. A busca consulta o histórico de cargas: códigos lidos nos coletores com app 0.5.2 ou mais
          novo, guardados por 1 ano. O CTRC só é encontrado quando apareceu numa mensagem de erro do SSW.
        </EmptyState>
      )}

      {code && results && results.length > 0 && (
        <div className={s.results} aria-busy={pending || undefined}>
          <div className={s.resultHead}>
            <h2 className={s.resultTitle}>{loads > 1 ? `Este código aparece em ${loads} cargas` : loads === 1 ? "Encontrado em 1 carga" : "Encontrado fora de uma carga"}</h2>
            <p className={s.resultSub}>
              {identify(code, results)}. {fmtQty(results.length)} {results.length === 1 ? "bipagem" : "bipagens"}
              {results.length >= 100 ? " (as 100 mais recentes)" : ""}.
            </p>
          </div>

          {groups.map((g) => (
            <section key={g.key} className={s.group} aria-label={g.op ? `Carga ${g.op.plate}` : `Bipagens fora de uma carga no coletor ${g.device.name}`}>
              {g.op ? <LoadCard g={g} /> : null}
              <div className={s.hitsHead}>
                <h3 className={s.hitsTitle}>{g.op ? "Histórico de bipagens deste código" : `Fora de uma carga, no coletor ${g.device.name}`}</h3>
                <span className={s.hitsCount}>
                  {fmtQty(g.hits.length)} {g.hits.length === 1 ? "bipagem" : "bipagens"}
                </span>
              </div>
              <Table caption="Bipagens deste código, mais recentes primeiro" frameClassName={s.frame}>
                <thead>
                  <tr>
                    <Th className={s.colWhen}>Data e hora</Th>
                    <Th className={s.colCode}>Volume</Th>
                    <Th className={s.colState}>Estado</Th>
                    <Th>Mensagem original do SSW</Th>
                    <Th num className={s.colPos}>
                      Posição
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {g.hits.map((r, i) => {
                    const k = kindOf(r.kind);
                    return (
                      <Tr key={`${r.at}-${i}`}>
                        <Td mono className={s.nowrap}>
                          {dayTime(r.at)}
                        </Td>
                        <Td mono className={s.nowrap}>
                          {r.code}
                        </Td>
                        <Td>
                          <Badge tone={k.tone} icon={k.icon}>
                            {k.label}
                          </Badge>
                        </Td>
                        <Td>
                          <span className={s.msg}>{r.error ?? k.msg}</span>
                          {r.shotId && <Shot id={r.shotId} />}
                        </Td>
                        <Td num className={s.nowrap}>
                          {r.readQty === null ? "—" : fmtQty(r.readQty)}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
              <ol className={s.hitCards} aria-label="Bipagens deste código, mais recentes primeiro">
                {g.hits.map((r, i) => {
                  const k = kindOf(r.kind);
                  return (
                    <li key={`${r.at}-${i}`} className={s.hitCard}>
                      <div className={s.hitTop}>
                        <Badge tone={k.tone} icon={k.icon}>
                          {k.label}
                        </Badge>
                        <span className={s.hitWhen}>{dayTime(r.at)}</span>
                      </div>
                      <span className={s.hitCode}>{r.code}</span>
                      <span className={s.msg}>{r.error ?? k.msg}</span>
                      {r.readQty !== null && <span className={s.hitPos}>Posição {fmtQty(r.readQty)}</span>}
                      {r.shotId && <Shot id={r.shotId} />}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}

          <Link href={HREF} className={s.newSearch}>
            <Icon name="seta-esquerda" size={16} /> Nova consulta
          </Link>
        </div>
      )}
    </div>
  );
}

function LoadCard({ g }: { g: Group }) {
  const op = g.op!;
  const st = statusOf(op);
  const last = g.hits[0]?.at;
  return (
    <div className={s.card}>
      <div className={s.cardHead}>
        <div className={s.cardTitle}>
          <span className={s.plate}>{op.plate}</span>
          <span className={s.cardSub}>
            {op.fnLabel}
            {op.user ? `, ${op.user}` : ""}, início {shortDayTime(op.startedAt)}
          </span>
        </div>
        <Badge tone={st.tone} icon={st.icon}>
          {st.label}
        </Badge>
      </div>
      <dl className={s.facts}>
        <div>
          <dt>Colaborador</dt>
          <dd>{op.user ?? "—"}</dd>
        </div>
        <div>
          <dt>Coletor</dt>
          <dd>
            <Link href={`/devices/${g.device.id}`} prefetch={false} className={s.link} aria-label={`Abrir o coletor ${g.device.name}`}>
              {g.device.name}
            </Link>
          </dd>
        </div>
        {op.branch && (
          <div>
            <dt>Unidade</dt>
            <dd>{op.branch}</dd>
          </div>
        )}
        <div>
          <dt>Última leitura deste código</dt>
          <dd className={s.tab}>{last ? dayTime(last) : "—"}</dd>
        </div>
      </dl>
      <ButtonLink href={`/operations/${g.device.id}?op=${op.id}`} prefetch={false} variant="secondary" iconEnd="seta-direita" className={s.open}>
        Abrir carga
      </ButtonLink>
    </div>
  );
}

function Shot({ id }: { id: string }) {
  return (
    <a href={`/scan-shots/${id}`} target="_blank" rel="noopener" className={s.shot}>
      <Icon name="captura" size={14} /> Ver captura da tela
    </a>
  );
}
