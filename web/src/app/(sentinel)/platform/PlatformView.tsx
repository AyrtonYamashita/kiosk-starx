"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Badge, Button, ButtonLink, Chip, Chips, EmptyState, PageHeader, Pagination, SearchInput, Table, Td, Th, Tr } from "@/ds";
import { enterTenant } from "@/lib/actions";
import type { PlatformTenant } from "@/lib/api";
import { ago } from "@/lib/format";
import { MODULE_LABEL } from "@/lib/plan";
import { CATS, PAGE_SIZE, type Cat, type PlatformAuditRow } from "./audit";
import { EditTenantDrawer } from "./TenantForms";
import s from "./platform.module.css";

type Filter = "all" | "active" | "suspended";
const FILTERS: Record<Filter, string> = { all: "Todas", active: "Ativas", suspended: "Suspensas" };

const planLabel = (t: PlatformTenant) => ["Kiosk", ...t.modules.map((m) => MODULE_LABEL[m] ?? m)].join(" + ");
const fold = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function PlatformView({
  tenants,
  currentTenantId,
  audit,
  auditTotal,
  page,
  cat,
  created,
  now,
}: {
  tenants: PlatformTenant[];
  currentTenantId: string | null;
  audit: PlatformAuditRow[];
  auditTotal: number;
  page: number;
  cat: Cat;
  created: string | null;
  now: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const editing = tenants.find((t) => t.id === editId) ?? null;

  const list = useMemo(() => {
    const t = fold(q.trim());
    return tenants.filter((x) => (filter === "all" || x.status === filter) && (!t || fold(`${x.name} ${x.slug}`).includes(t)));
  }, [tenants, filter, q]);

  const auditHref = (p: number, c: Cat = cat) => {
    const u = new URLSearchParams();
    if (c !== "all") u.set("cat", c);
    if (p > 1) u.set("pagina", String(p));
    return `/platform${u.size ? `?${u}` : ""}#auditoria`;
  };

  return (
    <div className={s.page}>
      <PageHeader
        title="Empresas"
        subtitle="Todas as empresas cadastradas na plataforma"
        actions={
          <ButtonLink href="/platform/new" icon="mais">
            Cadastrar nova empresa
          </ButtonLink>
        }
        mobileActions={<ButtonLink href="/platform/new" icon="mais" iconOnly label="Cadastrar nova empresa" />}
      />

      {created && (
        <div className={s.notice} role="status">
          <Badge tone="success">Criada</Badge>
          <span>
            Empresa <strong>{created}</strong> criada. Passe a senha inicial do administrador por um canal seguro; ele troca em Minha conta.
          </span>
        </div>
      )}

      <section className={s.card} aria-labelledby="empresas">
        <div className={s.cardHead}>
          <div className={s.cardHeadText}>
            <h2 id="empresas" className={s.cardTitle}>
              Empresas cadastradas
            </h2>
            <span className={s.count}>
              {list.length} de {tenants.length}
            </span>
          </div>
          <div className={s.tools}>
            <Chips role="group" aria-label="Situação">
              {(Object.keys(FILTERS) as Filter[]).map((k) => (
                <Chip key={k} size="sm" pressed={filter === k} icon={filter === k ? "check" : undefined} onClick={() => setFilter(k)}>
                  {FILTERS[k]}
                </Chip>
              ))}
            </Chips>
            <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empresa ou apelido" aria-label="Buscar empresa" controlClassName={s.search} />
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState icon="empresa" title={tenants.length ? "Nenhuma empresa com esse filtro" : "Nenhuma empresa cadastrada"} center />
        ) : (
          <>
            <div className={s.cardBody}>
              <Table caption="Empresas cadastradas" frameClassName={s.frame}>
                <thead>
                  <tr>
                    <Th>Empresa</Th>
                    <Th>Situação</Th>
                    <Th className={s.colDevices}>Dispositivos</Th>
                    <Th>Plano</Th>
                    <Th num>Usuários</Th>
                    <Th>Último contato</Th>
                    <Th className={s.colActions}>
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((t) => (
                    <Tr key={t.id}>
                      <Td>
                        <span className={s.tenant}>
                          <span className={s.tenantName}>
                            {t.name}
                            {t.id === currentTenantId && <Badge tone="info">Você está nela</Badge>}
                          </span>
                          <span className={s.slug}>{t.slug}</span>
                        </span>
                      </Td>
                      <Td>
                        <Status t={t} />
                      </Td>
                      <Td>
                        <Devices t={t} />
                      </Td>
                      <Td className={s.nowrap}>{planLabel(t)}</Td>
                      <Td num>{t.users}</Td>
                      <Td className={s.nowrap}>{t.lastSeenAt ? ago(t.lastSeenAt, now) : "—"}</Td>
                      <Td>
                        <Actions t={t} onEdit={() => setEditId(t.id)} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className={s.cards}>
              {list.map((t) => (
                <li key={t.id} className={s.tenantCard}>
                  <div className={s.tenantCardTop}>
                    <span className={s.tenant}>
                      <span className={s.tenantName}>{t.name}</span>
                      <span className={s.slug}>{t.slug}</span>
                    </span>
                    <Status t={t} />
                  </div>
                  {t.id === currentTenantId && <Badge tone="info">Você está nela</Badge>}
                  <Devices t={t} />
                  <dl className={s.facts}>
                    <div>
                      <dt>Plano</dt>
                      <dd>{planLabel(t)}</dd>
                    </div>
                    <div>
                      <dt>Usuários</dt>
                      <dd>{t.users}</dd>
                    </div>
                    <div>
                      <dt>Último contato</dt>
                      <dd>{t.lastSeenAt ? ago(t.lastSeenAt, now) : "—"}</dd>
                    </div>
                  </dl>
                  <Actions t={t} onEdit={() => setEditId(t.id)} block />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section id="auditoria" className={s.card} aria-labelledby="auditoria-titulo" aria-busy={pending || undefined}>
        <div className={s.cardHead}>
          <div className={`${s.cardHeadText} ${s.headStack}`}>
            <h2 id="auditoria-titulo" className={s.cardTitle}>
              Auditoria da plataforma
            </h2>
            <span className={s.sub}>Tudo o que acontece na plataforma, do mais recente ao mais antigo</span>
          </div>
          <div className={s.tools}>
            <Chips role="group" aria-label="Categoria">
              {(Object.keys(CATS) as Cat[]).map((k) => (
                <Chip key={k} size="sm" pressed={cat === k} icon={cat === k ? "check" : undefined} onClick={() => start(() => router.push(auditHref(1, k), { scroll: false }))}>
                  {CATS[k]}
                </Chip>
              ))}
            </Chips>
            <ButtonLink size="sm" href={`/platform/auditoria.csv${cat !== "all" ? `?cat=${cat}` : ""}`} variant="secondary" icon="baixar" prefetch={false} download>
              Exportar CSV
            </ButtonLink>
          </div>
        </div>

        {audit.length === 0 ? (
          <EmptyState icon="auditoria" title={cat === "all" ? "Nenhum evento ainda" : "Nenhum evento nesta categoria"} center />
        ) : (
          <>
            <div className={s.cardBody}>
              <Table caption="Auditoria da plataforma" frameClassName={s.frame}>
                <thead>
                  <tr>
                    <Th className={s.colWhen}>Quando</Th>
                    <Th>Quem</Th>
                    <Th>O que aconteceu</Th>
                    <Th>Empresa</Th>
                    <Th className={s.colIp}>Origem</Th>
                    <Th>Resultado</Th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((r) => (
                    <tr key={r.id}>
                      <Td mono muted className={s.nowrap}>
                        {r.when}
                      </Td>
                      <Td truncate>{r.who}</Td>
                      <Td>{r.what}</Td>
                      <Td muted={r.tenant === "Plataforma"} truncate>
                        {r.tenant}
                      </Td>
                      <Td mono muted className={s.colIp}>
                        {r.ip}
                      </Td>
                      <Td>
                        <Result ok={r.ok} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className={s.cards}>
              {audit.map((r) => (
                <li key={r.id} className={s.auditCard}>
                  <span className={s.auditTop}>
                    <span className={s.auditWhat}>{r.what}</span>
                    <Result ok={r.ok} />
                  </span>
                  <span className={s.auditMeta}>
                    {r.who} · {r.tenant}
                  </span>
                  <span className={s.auditMono}>
                    {r.when} · {r.ip}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className={s.foot}>
          <Pagination page={page} pageSize={PAGE_SIZE} total={auditTotal} href={(p) => auditHref(p)} label="Páginas da auditoria" />
        </div>
      </section>

      <EditTenantDrawer tenant={editing} open={!!editing} onOpenChange={(o) => !o && setEditId(null)} />
    </div>
  );
}

function Status({ t }: { t: PlatformTenant }) {
  return t.status === "active" ? (
    <Badge tone="success" icon="check">
      Ativa
    </Badge>
  ) : (
    <Badge tone="danger" icon="fechar">
      Suspensa
    </Badge>
  );
}

function Result({ ok }: { ok: boolean }) {
  return ok ? (
    <Badge tone="success" icon="check">
      Sucesso
    </Badge>
  ) : (
    <Badge tone="danger" icon="fechar">
      Falha
    </Badge>
  );
}

/** Coletores cadastrados contra o limite do plano, e quantos estão online agora. */
function Devices({ t }: { t: PlatformTenant }) {
  const full = t.deviceLimit != null && t.devices >= t.deviceLimit;
  return (
    <span className={s.devices} title={`${t.online} online agora`}>
      {t.deviceLimit != null ? (
        <span className={s.track} aria-hidden>
          <span className={full ? `${s.fill} ${s.fillFull}` : s.fill} style={{ width: `${t.deviceLimit ? Math.min(100, (t.devices / t.deviceLimit) * 100) : 100}%` }} />
        </span>
      ) : (
        <span className={s.noLimit}>sem limite</span>
      )}
      <span className={s.devNums}>
        {t.devices}
        {t.deviceLimit != null && ` / ${t.deviceLimit}`}
        <span className="sr-only">{t.deviceLimit != null ? ` coletores de ${t.deviceLimit} do plano` : " coletores"}, {t.online} online</span>
      </span>
    </span>
  );
}

function Actions({ t, onEdit, block }: { t: PlatformTenant; onEdit: () => void; block?: boolean }) {
  return (
    <span className={block ? `${s.actions} ${s.actionsBlock}` : s.actions}>
      <form action={enterTenant}>
        <input type="hidden" name="id" value={t.id} />
        <Button type="submit" variant="tertiary" size="sm" title="Ver a empresa como um administrador dela (fica na auditoria)">
          Entrar
        </Button>
      </form>
      <Button variant="secondary" size="sm" icon="editar" onClick={onEdit}>
        Editar
      </Button>
    </span>
  );
}
