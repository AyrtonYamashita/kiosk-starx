"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Avatar, ButtonLink, Button, Card, ConfirmDialog, EmptyState, Icon, PageHeader, SearchInput, Table, Td, Th, Tr, type IconName } from "@/ds";
import { anonymizeSubject } from "@/lib/actions";
import { TZ } from "@/lib/format";
import { useRun } from "../devices/[id]/DeviceForms";
import s from "./privacy.module.css";

export type Subject = { user: string; operations: number; firstAt: string; lastAt: string; scans: number };

/** a API devolve no máximo os 50 mais recentes */
const LIMIT = 50;

const RIGHTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "buscar", title: "Confirmar o que existe", text: "A lista mostra as cargas e as bipagens de cada pessoa guardadas no sistema." },
  { icon: "baixar", title: "Entregar cópia dos dados", text: "Exportar baixa um arquivo com tudo o que consta sobre a pessoa." },
  { icon: "usuarios", title: "Anonimizar", text: "Tira o usuário do SSW das cargas e mantém os números, sem volta." },
];

const num = (n: number) => n.toLocaleString("pt-BR");
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ });
const exportHref = (user: string) => `/titulares/export/${encodeURIComponent(user)}`;

export function PrivacyView({ q, subjects }: { q: string; subjects: Subject[] }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [searching, start] = useTransition();
  const [target, setTarget] = useState<Subject | null>(null);
  const [open, setOpen] = useState(false);
  const { run } = useRun();

  // busca no servidor (a lista vem filtrada da API), um instante depois de parar de digitar
  useEffect(() => {
    const next = text.trim();
    if (next === q) return;
    const t = setTimeout(() => start(() => router.replace(next ? `/titulares?q=${encodeURIComponent(next)}` : "/titulares", { scroll: false })), 300);
    return () => clearTimeout(t);
  }, [text, q, router]);

  const ask = (x: Subject) => {
    setTarget(x);
    setOpen(true);
  };

  const count =
    subjects.length === LIMIT
      ? `As ${LIMIT} mais recentes; refine a busca`
      : `${subjects.length} ${subjects.length === 1 ? (q ? "resultado" : "pessoa") : q ? "resultados" : "pessoas"}`;

  const empty = (
    <EmptyState icon={q ? "buscar" : "colaboradores"} title={q ? "Ninguém com esse usuário do SSW" : "Nenhuma pessoa com bipagens"}>
      {q ? "Confira a grafia ou busque pelo começo do usuário." : "As pessoas aparecem aqui quando bipam em uma carga."}
    </EmptyState>
  );

  return (
    <div className={s.page}>
      <header className={s.mobileHead}>
        <ButtonLink href="/conta" variant="secondary" icon="seta-esquerda" iconOnly label="Voltar para Conta" />
        <h1 className={s.mobileTitle}>Privacidade</h1>
      </header>
      <p className={s.mobileSub}>Direitos dos titulares dos dados, art. 18 da LGPD</p>
      <PageHeader className={s.desktopHead} title="Privacidade" subtitle="Direitos dos titulares dos dados, conforme o art. 18 da LGPD" />

      <ul className={s.rights} aria-label="Direitos atendidos aqui">
        {RIGHTS.map((r) => (
          <li key={r.title} className={s.right}>
            <span className={s.rightIcon} aria-hidden="true">
              <Icon name={r.icon} size={20} />
            </span>
            <span className={s.rightText}>
              <strong className={s.rightTitle}>{r.title}</strong>
              <span className={s.rightBody}>{r.text}</span>
            </span>
          </li>
        ))}
      </ul>

      <Card padding="none" className={s.card}>
        <h2 className={s.cardTitle}>Pessoas com bipagens registradas</h2>
        <div className={s.tools} role="search">
          <SearchInput
            controlClassName={s.search}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Buscar pelo usuário do SSW"
            aria-label="Buscar pelo usuário do SSW"
            maxLength={64}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            loading={searching}
          />
          <span className={s.count} role="status">
            {count}
          </span>
        </div>

        {subjects.length === 0 ? (
          <div className={s.empty}>{empty}</div>
        ) : (
          <>
            <Table caption="Pessoas com bipagens registradas" busy={searching} className={s.table} frameClassName={s.frame}>
              <thead>
                <tr>
                  <Th>Pessoa</Th>
                  <Th num className={s.colNum}>
                    Cargas
                  </Th>
                  <Th num className={s.colNum}>
                    Bipagens
                  </Th>
                  <Th className={clsx(s.colDate, s.gap, s.colFirst)}>Primeira bipagem</Th>
                  <Th className={clsx(s.colDate, s.gapTablet)}>Última bipagem</Th>
                  <Th className={s.colActions}>Ações</Th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((x) => (
                  <Tr key={x.user}>
                    <Td>
                      <span className={s.who}>
                        <Avatar name={x.user} size="sm" />
                        <span className={s.user}>{x.user}</span>
                      </span>
                    </Td>
                    <Td num>{num(x.operations)}</Td>
                    <Td num>{num(x.scans)}</Td>
                    <Td className={clsx(s.gap, s.colFirst)}>{day(x.firstAt)}</Td>
                    <Td className={s.gapTablet}>{day(x.lastAt)}</Td>
                    <Td>
                      <span className={s.actions}>
                        <ButtonLink href={exportHref(x.user)} download prefetch={false} size="sm" variant="secondary" icon="baixar" aria-label={`Exportar os dados de ${x.user}`}>
                          Exportar
                        </ButtonLink>
                        <Button size="sm" variant="danger" onClick={() => ask(x)} aria-label={`Anonimizar ${x.user}`}>
                          Anonimizar
                        </Button>
                      </span>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>

            <ul className={s.list} aria-label="Pessoas com bipagens registradas" aria-busy={searching || undefined}>
              {subjects.map((x) => (
                <li key={x.user} className={s.item}>
                  <span className={s.who}>
                    <Avatar name={x.user} />
                    <span className={s.user}>{x.user}</span>
                  </span>
                  <dl className={s.facts}>
                    <div>
                      <dt>Cargas</dt>
                      <dd>{num(x.operations)}</dd>
                    </div>
                    <div>
                      <dt>Bipagens</dt>
                      <dd>{num(x.scans)}</dd>
                    </div>
                    <div>
                      <dt>Primeira</dt>
                      <dd className={s.plain}>{day(x.firstAt)}</dd>
                    </div>
                    <div>
                      <dt>Última</dt>
                      <dd className={s.plain}>{day(x.lastAt)}</dd>
                    </div>
                  </dl>
                  <span className={s.itemActions}>
                    <ButtonLink href={exportHref(x.user)} download prefetch={false} variant="secondary" icon="baixar" block aria-label={`Exportar os dados de ${x.user}`}>
                      Exportar
                    </ButtonLink>
                    <Button variant="danger" block onClick={() => ask(x)} aria-label={`Anonimizar ${x.user}`}>
                      Anonimizar
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {target && (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={`Anonimizar ${target.user}?`}
          description="Os dados desta pessoa deixam de poder ser identificados. Esta ação não pode ser desfeita."
          confirmLabel="Anonimizar dados"
          check="Entendo que a anonimização é permanente e não pode ser revertida"
          onConfirm={async () => {
            // a action confere de novo no servidor: o usuário do SSW vai repetido como confirmação
            const ok = await run(
              anonymizeSubject,
              { user: target.user, confirm: target.user },
              { title: "Dados anonimizados", message: "A pessoa não aparece mais pelo usuário do SSW." },
            );
            if (!ok) throw new Error("falhou");
          }}
        >
          <dl className={s.change}>
            <div>
              <dt>Usuário do SSW</dt>
              <dd>
                <span className={s.mono}>{target.user}</span>
                <Icon name="seta-direita" size={16} aria-hidden="true" />
                <span>removido</span>
              </dd>
            </div>
            <div>
              <dt>Cargas e bipagens</dt>
              <dd>
                {num(target.operations)} {target.operations === 1 ? "carga" : "cargas"} e {num(target.scans)} {target.scans === 1 ? "bipagem" : "bipagens"} ficam nos relatórios, sem identificação
              </dd>
            </div>
            <div>
              <dt>Capturas de erro</dt>
              <dd>Apagadas</dd>
            </div>
          </dl>
          <p className={s.before}>
            Se a pessoa pediu uma cópia, <a href={exportHref(target.user)} download>exporte os dados antes</a>.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
