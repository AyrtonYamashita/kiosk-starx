"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  BatteryGlyph,
  BatteryReading,
  Button,
  ButtonLink,
  CellGlyph,
  Checkbox,
  ChoiceGroup,
  Chip,
  Chips,
  ClearFilters,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Field,
  Icon,
  KioskGlyph,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Modal,
  PageHeader,
  Pagination,
  RowLink,
  Popover,
  SearchInput,
  Select,
  SignalReading,
  Table,
  Td,
  Textarea,
  Th,
  Tr,
  WifiGlyph,
  BottomSheet,
  useToast,
} from "@/ds";
import { bulkAssignProfile, sendCommand } from "@/lib/actions";
import { useMediaQuery } from "@/lib/client";
import type { DeviceKind, DeviceSummary, Profile } from "@/lib/api";
import { KIND_PARAM } from "@/lib/deviceKind";
import { ago, configStatusLabel } from "@/lib/format";
import {
  CONN_LABEL,
  EMPTY,
  LINK_LABEL,
  NONE,
  STATE_LABEL,
  countActive,
  kindNoun,
  kioskOn,
  modelOf,
  netOf,
  options,
  passes,
  personOf,
  type Conn,
  type Filters,
  type Link as LinkKind,
  type Opt,
  type State,
} from "./devices-model";
import s from "./devices.module.css";

type Current = {
  versionName: string;
  versionCode: number;
  codes: Record<string, number>;
} | null;
type Repo = { packageName: string; label: string }[];

/** toque longo que seleciona um aparelho no celular */
const LONG_PRESS_MS = 450;
const MESSAGE_MAX = 200;
/** linhas por página da tabela (no celular a lista de cartões rola inteira) */
const PAGE_SIZE = 10;
/** nome do aplicativo do aparelho na coluna Aplicativo */
const APP_NAME = "Sentinel";

export function DevicesView({
  kind,
  devices,
  counts,
  profiles,
  repo,
  current,
}: {
  kind: DeviceKind;
  /** só os aparelhos deste tipo */
  devices: DeviceSummary[];
  counts: Record<DeviceKind, number>;
  profiles: Pick<Profile, "id" | "name">[];
  repo: Repo;
  /** versão atual do app do kiosk e o código de cada versão vista nos aparelhos */
  current: Current;
}) {
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const narrow = useMediaQuery("(max-width: 767px)");
  // página guardada com a busca e os filtros em que foi escolhida: mudar qualquer um volta para a primeira
  const pageKey = JSON.stringify([q, f, kind]);
  const [pageState, setPageState] = useState({ key: pageKey, n: 1 });
  const page = pageState.key === pageKey ? pageState.n : 1;
  const setPage = (n: number) => setPageState({ key: pageKey, n });
  const updated = useUpdatedAt(devices);
  const phones = kind === "phone";

  const outdated = (d: DeviceSummary) => {
    if (!current || !d.appVersion) return false;
    const code = current.codes[d.appVersion];
    return code !== undefined ? code < current.versionCode : false;
  };

  const opts = useMemo(() => {
    const profileName = new Map(profiles.map((p) => [p.id, p.name]));
    return {
      user: options(
        devices,
        personOf,
        (k) => k,
        phones ? "Sem responsável" : "Sem usuário",
      ),
      profile: options(
        devices,
        (d) => d.profileId,
        (k) => profileName.get(k) ?? "perfil removido",
        "Sem perfil",
      ),
      model: options(devices, modelOf, (k) => k, "sem modelo"),
      net: options(devices, netOf, (k) => k, "sem rede"),
      version: options(
        devices,
        (d) => d.appVersion,
        (k) => k,
        "sem versão",
      ),
    };
  }, [devices, profiles, phones]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return devices.filter((d) => passes(d, f, needle, outdated));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, f, q, current]);
  // a página nunca passa da última (a lista pode encolher quando a página se atualiza)
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const shownPage = Math.min(page, pages);
  const pageList = narrow
    ? list
    : list.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);

  const online = devices.filter((d) => d.online).length;
  const active = countActive(f);
  const allShown = list.length > 0 && list.every((d) => selected.has(d.id));
  const someShown = list.some((d) => selected.has(d.id));
  const toggle = (id: string) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const openFilters = () => {
    setDraft(f);
    setFiltersOpen(true);
  };
  const toggleIn = <T,>(arr: T[], v: T) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  const clearAll = () => {
    setF(EMPTY);
    setQ("");
  };

  // chips do que está aplicado (cada um tira o próprio filtro)
  const applied: { key: string; label: string; remove: () => void }[] = [
    ...f.conn.map((c) => ({
      key: `c-${c}`,
      label: CONN_LABEL[c],
      remove: () =>
        setF((x) => ({ ...x, conn: x.conn.filter((v) => v !== c) })),
    })),
    ...f.link.map((l) => ({
      key: `l-${l}`,
      label: LINK_LABEL[l],
      remove: () =>
        setF((x) => ({ ...x, link: x.link.filter((v) => v !== l) })),
    })),
    ...f.state.map((st) => ({
      key: `s-${st}`,
      label: STATE_LABEL[st],
      remove: () =>
        setF((x) => ({ ...x, state: x.state.filter((v) => v !== st) })),
    })),
    ...(["user", "profile", "model", "net", "version"] as const)
      .filter((k) => f[k])
      .map((k) => ({
        key: k,
        label: opts[k].find((o) => o.key === f[k])?.label ?? f[k],
        remove: () => setF((x) => ({ ...x, [k]: "" })),
      })),
  ];

  // atalhos do celular: Online, Offline, Bateria baixa, Kiosk (ligam e desligam)
  const quick = (label: string, on: boolean, flip: () => void) => (
    <Chip
      key={label}
      size="sm"
      pressed={on}
      icon={on ? "check" : undefined}
      onClick={flip}
    >
      {label}
    </Chip>
  );

  return (
    <div className={s.page}>
      <PageHeader
        title={narrow ? "Aparelhos" : "Painel de aparelhos"}
        after={
          <span className={s.desktopOnly}>
            <Legend phones={phones} />
          </span>
        }
        subtitle={`${devices.length} ${kindNoun(kind, devices.length)}, ${online} online`}
        actions={
          <>
            <Button variant="secondary" icon="filtro" onClick={openFilters}>
              Filtros{active > 0 && <span className={s.count}>{active}</span>}
            </Button>
            <ButtonLink href="/enroll" variant="primary" icon="mais">
              Cadastrar aparelho
            </ButtonLink>
          </>
        }
        mobileActions={
          <>
            <Legend phones={phones} mobile />
            <Button
              variant="tertiary"
              size="lg"
              iconOnly
              icon="filtro"
              className={s.iconAction}
              label={active > 0 ? `Filtros, ${active} aplicados` : "Filtros"}
              onClick={openFilters}
            />
          </>
        }
      />

      <nav className={s.kinds} aria-label="Tipo de aparelho">
        {(["collector", "phone"] as const).map((k) => (
          <Link
            key={k}
            href={k === "collector" ? "/" : `/?tipo=${KIND_PARAM[k]}`}
            className={s.kind}
            aria-current={k === kind ? "page" : undefined}
          >
            {k === "collector" ? "Coletores" : "Celulares"}
            <span className={s.kindCount}>{counts[k]}</span>
          </Link>
        ))}
      </nav>

      <div className={s.toolbar}>
        <SearchInput
          controlClassName={s.search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            narrow
              ? phones
                ? "Buscar celular ou responsável"
                : "Buscar aparelho ou usuário"
              : phones
                ? "Buscar por celular, responsável ou série"
                : "Buscar por aparelho, usuário ou série"
          }
          aria-label="Buscar aparelhos"
        />
        <Chips className={s.appliedChips} aria-label="Filtros aplicados">
          {applied.map((a) => (
            <Chip
              key={a.key}
              active
              icon="check"
              onRemove={a.remove}
              removeLabel={`Tirar ${a.label}`}
            >
              {a.label}
            </Chip>
          ))}
          {(applied.length > 0 || q) && <ClearFilters onClick={clearAll} />}
        </Chips>
        <Chips className={s.quickChips} aria-label="Atalhos de filtro">
          {quick("Online", f.conn.length === 1 && f.conn[0] === "online", () =>
            setF((x) => ({
              ...x,
              conn:
                x.conn.length === 1 && x.conn[0] === "online" ? [] : ["online"],
            })),
          )}
          {quick(
            "Offline",
            f.conn.length === 1 && f.conn[0] === "offline",
            () =>
              setF((x) => ({
                ...x,
                conn:
                  x.conn.length === 1 && x.conn[0] === "offline"
                    ? []
                    : ["offline"],
              })),
          )}
          {quick("Bateria baixa", f.state.includes("low"), () =>
            setF((x) => ({ ...x, state: toggleIn(x.state, "low" as State) })),
          )}
          {quick("Kiosk", f.state.includes("kiosk"), () =>
            setF((x) => ({ ...x, state: toggleIn(x.state, "kiosk" as State) })),
          )}
        </Chips>
        <span className={`${s.shown} ${s.mobileOnly}`} aria-live="polite">
          {list.length === devices.length
            ? `${devices.length} ${kindNoun(kind, devices.length)}`
            : `${list.length} de ${devices.length}`}
          , {online} online
        </span>
        <span className={`${s.shown} ${s.desktopOnly}`}>{updated}</span>
      </div>

      {selected.size > 0 && (
        <BulkBar
          ids={[...selected]}
          profiles={profiles}
          repo={repo}
          onClear={() => setSelected(new Set())}
          onSelectAll={
            narrow && !allShown
              ? () => setSelected(new Set(list.map((d) => d.id)))
              : undefined
          }
          total={list.length}
        />
      )}

      {devices.length === 0 ? (
        <EmptyState
          icon="dispositivos"
          title={
            phones ? "Nenhum celular cadastrado" : "Nenhum coletor cadastrado"
          }
          action={
            <ButtonLink href="/enroll" variant="primary" icon="mais">
              Cadastrar aparelho
            </ButtonLink>
          }
        >
          {phones
            ? "Gere um código do tipo Celular em Cadastrar aparelho, ou instale o kiosk com um perfil de celular."
            : "Gere um código do tipo Coletor em Cadastrar aparelho e use o QR, o cabo USB ou o código no aparelho."}
        </EmptyState>
      ) : list.length === 0 ? (
        <EmptyState
          icon="filtro"
          title="Nenhum aparelho com esses filtros"
          action={
            <Button variant="secondary" onClick={clearAll}>
              Limpar filtros
            </Button>
          }
        >
          Tire um filtro ou mude a busca para ver mais aparelhos.
        </EmptyState>
      ) : narrow ? (
        <DeviceCards
          list={list}
          selected={selected}
          toggle={toggle}
          outdated={outdated}
        />
      ) : (
        <Table
          caption={phones ? "Celulares" : "Coletores"}
          className={s.table}
          frameClassName={s.frame}
        >
          <colgroup>
            <col className={s.cSel} />
            <col className={s.cName} />
            <col className={s.cUser} />
            <col className={s.cProfile} />
            <col className={s.cConn} />
            <col className={s.cLink} />
            <col className={s.cBatt} />
            <col className={s.cKiosk} />
            <col className={s.cSeen} />
            <col className={s.cGo} />
          </colgroup>
          <thead>
            <tr>
              <Th shrink>
                <Checkbox
                  aria-label="Selecionar todos os exibidos"
                  checked={allShown}
                  indeterminate={someShown && !allShown}
                  onChange={() =>
                    setSelected(
                      allShown ? new Set() : new Set(list.map((d) => d.id)),
                    )
                  }
                />
              </Th>
              <Th>Aparelho</Th>
              <Th>{phones ? "Responsável" : "Usuário"}</Th>
              <Th>Aplicativo</Th>
              <Th className={s.center}>Conexão</Th>
              <Th>Conectividade</Th>
              <Th>Bateria</Th>
              <Th className={s.center}>Kiosk</Th>
              <Th>Último sinal</Th>
              <Th shrink>
                <span className="sr-only">Abrir</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {pageList.map((d) => (
              <DeviceRow
                key={d.id}
                d={d}
                sel={selected.has(d.id)}
                toggle={toggle}
                outdated={outdated(d)}
                current={current?.versionName}
              />
            ))}
          </tbody>
        </Table>
      )}

      {!narrow && list.length > 0 && (
        <Pagination
          className={s.pager}
          page={shownPage}
          pageSize={PAGE_SIZE}
          total={list.length}
          onPage={setPage}
          label="Páginas de aparelhos"
        />
      )}

      {narrow && selected.size === 0 && list.length > 0 && (
        <p className={s.hint}>Toque e segure um aparelho para selecionar.</p>
      )}

      <FiltersPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        narrow={narrow}
        phones={phones}
        draft={draft}
        setDraft={setDraft}
        opts={opts}
        onApply={() => {
          setF(draft);
          setFiltersOpen(false);
        }}
        onClear={() => setDraft(EMPTY)}
        toggleIn={toggleIn}
      />
    </div>
  );
}

/** "Atualizado agora / há 2 min": quando a lista chegou do servidor pela última vez (a página se atualiza sozinha). */
function useUpdatedAt(devices: DeviceSummary[]) {
  const [at, setAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // a lista nova chegou: marca a hora fora da renderização
    const id = setTimeout(() => {
      const t = Date.now();
      setAt(t);
      setNow(t);
    }, 0);
    return () => clearTimeout(id);
  }, [devices]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const min = Math.floor((now - at) / 60_000);
  return min < 1 ? "Atualizado agora" : `Atualizado há ${min} min`;
}

/* ───────── linha da tabela ───────── */

function DeviceRow({
  d,
  sel,
  toggle,
  outdated,
  current,
}: {
  d: DeviceSummary;
  sel: boolean;
  toggle: (id: string) => void;
  outdated: boolean;
  current?: string;
}) {
  const [, cfgLabel, cfgHint] = configStatusLabel[d.configStatus];
  const sub = d.serial && d.serial !== d.name ? `SN ${d.serial}` : modelOf(d);
  const person = personOf(d);
  return (
    <Tr selected={sel} interactive>
      <Td shrink>
        <Checkbox
          aria-label={`Selecionar ${d.name}`}
          checked={sel}
          onChange={() => toggle(d.id)}
        />
      </Td>
      <Td>
        <RowLink href={`/devices/${d.id}`} prefetch={false} className={s.name}>
          {d.name}
        </RowLink>
        <span className={s.sub}>{sub}</span>
        {d.kind === "phone" && d.deviceOwner === false && (
          <span
            className={s.flag}
            title="Sem controle total: o celular não foi configurado zerado (sem bloqueio de desinstalação, Configurações com senha nem modo perdido travado)"
          >
            só monitorado
          </span>
        )}
      </Td>
      <Td truncate>
        {person ?? (
          <span className={s.muted}>
            {d.kind === "phone" ? "sem responsável" : "—"}
          </span>
        )}
      </Td>
      <Td>
        <span className={s.cellStack}>
          <span className={s.ellipsis}>{APP_NAME}</span>
          <AppVersion
            version={d.appVersion}
            outdated={outdated}
            current={current}
          />
        </span>
        {d.configStatus === "error" && (
          <span className={s.cfgError} title={cfgHint}>
            <Icon name="erro" size={14} /> {cfgLabel}
          </span>
        )}
      </Td>
      <Td className={s.center}>
        {d.online ? (
          <>
            <Icon name="sucesso" size={18} className={s.online} />
            <span className="status-label">Online</span>
          </>
        ) : (
          <>
            <Icon name="ponto" size={18} className={s.offline} />
            <span className="status-label">Offline</span>
          </>
        )}
      </Td>
      <Td>
        <SignalReading
          online={d.online}
          type={d.network?.type ?? null}
          rssi={d.network?.rssi ?? null}
          cellular={d.network?.cellular}
        />
      </Td>
      <Td>
        <BatteryReading
          pct={d.battery?.level ?? null}
          charging={d.battery?.charging}
        />
      </Td>
      <Td className={s.center}>
        {kioskOn(d) ? (
          <KioskGlyph />
        ) : (
          <span className={s.muted} aria-label="Fora do modo kiosk">
            —
          </span>
        )}
      </Td>
      <Td muted truncate>
        <span suppressHydrationWarning>{ago(d.lastSeenAt)}</span>
      </Td>
      <Td shrink>
        <Icon name="seta-direita" size={16} className={s.go} />
      </Td>
    </Tr>
  );
}

function AppVersion({
  version,
  outdated,
  current,
}: {
  version: string | null;
  outdated: boolean;
  current?: string;
}) {
  if (!version) return <span className={s.version}>sem versão</span>;
  if (!outdated) return <span className={s.version}>{version}</span>;
  return (
    <span
      className={s.outdated}
      title={
        current ? `Desatualizado: a versão atual é ${current}` : "Desatualizado"
      }
    >
      <Icon name="alerta" size={14} /> {version}
      <span className="status-label">desatualizado</span>
    </span>
  );
}

/* ───────── cards do celular (toque longo seleciona) ───────── */

function DeviceCards({
  list,
  selected,
  toggle,
  outdated,
}: {
  list: DeviceSummary[];
  selected: Set<string>;
  toggle: (id: string) => void;
  outdated: (d: DeviceSummary) => boolean;
}) {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const handlers = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      longPressed.current = false;
      if (e.button !== 0) return;
      cancel();
      const { clientX: x, clientY: y } = e;
      press.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          press.current = null;
          longPressed.current = true;
          toggle(id);
          navigator.vibrate?.(12);
        }, LONG_PRESS_MS),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => {
      // depois do toque longo, ou com algo selecionado, o toque marca/desmarca em vez de abrir
      if (longPressed.current) {
        longPressed.current = false;
        e.preventDefault();
        e.stopPropagation();
      } else if (selected.size > 0) {
        e.preventDefault();
        e.stopPropagation();
        toggle(id);
      }
    },
  });
  return (
    <ul className={s.cards} aria-label="Aparelhos">
      {list.map((d) => {
        const sel = selected.has(d.id);
        const sub =
          d.serial && d.serial !== d.name ? `SN ${d.serial}` : modelOf(d);
        const person = personOf(d);
        return (
          <li
            key={d.id}
            className={s.card}
            data-selected={sel || undefined}
            {...handlers(d.id)}
          >
            <div className={s.cardTop}>
              <Link
                href={`/devices/${d.id}`}
                className={s.cardLink}
                prefetch={false}
              >
                {sel && (
                  <Icon
                    name="sucesso"
                    size={16}
                    className={s.selIcon}
                    label="Selecionado"
                  />
                )}
                <span className={s.cardName}>{d.name}</span>
              </Link>
              <span className={s.cardSeen} suppressHydrationWarning>
                {d.online ? (
                  <>
                    <Icon name="sucesso" size={18} className={s.online} />
                    <span className="status-label">Online</span>
                  </>
                ) : (
                  <>
                    <Icon name="ponto" size={18} className={s.offline} />
                    <span className="status-label">Offline</span>
                  </>
                )}
                {ago(d.lastSeenAt)}
              </span>
            </div>
            <span className={s.sub}>{sub}</span>
            <div className={s.cardLine}>
              <SignalReading
                online={d.online}
                type={d.network?.type ?? null}
                rssi={d.network?.rssi ?? null}
                cellular={d.network?.cellular}
              />
              <BatteryReading
                pct={d.battery?.level ?? null}
                charging={d.battery?.charging}
              />
              {kioskOn(d) ? (
                <span className={s.kioskTag}>
                  <KioskGlyph /> Kiosk
                </span>
              ) : (
                <span className={s.muted} aria-label="Fora do modo kiosk">
                  —
                </span>
              )}
            </div>
            <div className={s.cardFoot}>
              <span className={s.ellipsis}>
                {person ?? (
                  <span className={s.muted}>
                    {d.kind === "phone" ? "sem responsável" : "sem usuário"}
                  </span>
                )}
              </span>
              <span className={s.cardApp}>
                <span className={s.ellipsis}>{APP_NAME}</span>
                <AppVersion version={d.appVersion} outdated={outdated(d)} />
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── legenda dos indicadores ───────── */

function Legend({ phones, mobile }: { phones: boolean; mobile?: boolean }) {
  const trigger = mobile ? (
    <Button
      variant="tertiary"
      size="lg"
      iconOnly
      icon="info"
      className={s.iconAction}
      label="Legenda dos indicadores"
    />
  ) : (
    <button
      type="button"
      className={s.legendBtn}
      aria-label="Legenda dos indicadores"
    >
      <Icon name="info" size={18} />
    </button>
  );
  return (
    <Popover trigger={trigger} title="Legenda dos indicadores" align="start">
      <ul className={s.legend}>
        <li>
          <span className={s.legendGlyph}>
            <Icon name="sucesso" size={18} className={s.online} />{" "}
            <Icon name="ponto" size={18} className={s.offline} />
          </span>
          Online ou offline
        </li>
        <li>
          <span className={s.legendGlyph}>
            <WifiGlyph dbm={-52} />
          </span>
          Wi-Fi forte, ≥ −60 dBm
        </li>
        <li>
          <span className={s.legendGlyph}>
            <WifiGlyph dbm={-68} />
          </span>
          Wi-Fi médio, −61 a −75 dBm
        </li>
        <li>
          <span className={s.legendGlyph}>
            <WifiGlyph dbm={-80} />
          </span>
          Wi-Fi fraco, abaixo de −75 dBm
        </li>
        {phones && (
          <li>
            <span className={s.legendGlyph}>
              <CellGlyph level={3} label="Dados móveis" />
            </span>
            Dados móveis, em barras
          </li>
        )}
        <li>
          <span className={s.legendGlyph}>
            <BatteryGlyph pct={84} /> <BatteryGlyph pct={12} />{" "}
            <BatteryGlyph pct={60} charging />
          </span>
          Bateria; vermelha abaixo de 20%; verde com raio ao carregar
        </li>
        <li>
          <span className={s.legendGlyph}>
            <KioskGlyph />
          </span>
          Modo kiosk ativo
        </li>
        <li>
          <span className={s.legendGlyph}>
            <span className={s.outdated}>
              <Icon name="alerta" size={14} /> 5.11
            </span>
          </span>
          Aplicativo desatualizado
        </li>
      </ul>
    </Popover>
  );
}

/* ───────── filtros (painel lateral; folha no celular) ───────── */

function FiltersPanel({
  open,
  onOpenChange,
  narrow,
  phones,
  draft,
  setDraft,
  opts,
  onApply,
  onClear,
  toggleIn,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  narrow: boolean;
  phones: boolean;
  draft: Filters;
  setDraft: (f: Filters | ((f: Filters) => Filters)) => void;
  opts: Record<"user" | "profile" | "model" | "net" | "version", Opt[]>;
  onApply: () => void;
  onClear: () => void;
  toggleIn: <T>(arr: T[], v: T) => T[];
}) {
  const n = countActive(draft);
  const box = <K extends "conn" | "link" | "state">(
    key: K,
    v: Filters[K][number],
    label: string,
  ) => (
    <Checkbox
      key={String(v)}
      label={label}
      checked={(draft[key] as string[]).includes(v as string)}
      onChange={() =>
        setDraft((d) => ({
          ...d,
          [key]: toggleIn(d[key] as string[], v as string),
        }))
      }
    />
  );
  const select = (
    key: "user" | "profile" | "model" | "net" | "version",
    label: string,
    all: string,
  ) =>
    opts[key].length > 0 && (
      <Field label={label}>
        <Select
          value={draft[key]}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
        >
          <option value="">{all}</option>
          {opts[key].map((o) => (
            <option key={o.key} value={o.key}>
              {o.label} ({o.count})
            </option>
          ))}
        </Select>
      </Field>
    );
  const body = (
    <div className={s.filters}>
      <ChoiceGroup legend="Conexão">
        {(["online", "offline"] as Conn[]).map((c) =>
          box("conn", c, CONN_LABEL[c]),
        )}
      </ChoiceGroup>
      <ChoiceGroup legend="Conectividade">
        {(["wifi", ...(phones ? ["cellular"] : []), "weak"] as LinkKind[]).map(
          (l) => box("link", l, LINK_LABEL[l]),
        )}
      </ChoiceGroup>
      <ChoiceGroup legend="Estados">
        {(["low", "kiosk", "outdated"] as State[]).map((st) =>
          box("state", st, STATE_LABEL[st]),
        )}
      </ChoiceGroup>
      {select("profile", "Perfil", "Todos os perfis")}
      {select("user", phones ? "Responsável" : "Usuário", "Todos")}
      {select("model", "Modelo", "Todos os modelos")}
      {select("net", "Rede", "Todas as redes")}
      {select("version", "Versão do app", "Todas as versões")}
    </div>
  );
  const footer = (
    <>
      <Button variant="tertiary" onClick={onClear} disabled={n === 0}>
        Limpar
      </Button>
      <Button variant="primary" onClick={onApply}>
        Aplicar
      </Button>
    </>
  );
  const title = (
    <span className={s.filtersTitle}>
      Filtros{n > 0 && <span className={s.count}>{n}</span>}
    </span>
  );
  if (narrow)
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange} title={title}>
        {body}
        <div className={s.sheetFoot}>{footer}</div>
      </BottomSheet>
    );
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={footer}
      width={320}
    >
      {body}
    </Drawer>
  );
}

/* ───────── seleção: perfil e comandos em massa ───────── */

type Pending =
  | { kind: "reboot" }
  | { kind: "message" }
  | { kind: "install" }
  | { kind: "profile"; id: string; name: string }
  | null;

function BulkBar({
  ids,
  profiles,
  repo,
  onClear,
  onSelectAll,
  total,
}: {
  ids: string[];
  profiles: Pick<Profile, "id" | "name">[];
  repo: Repo;
  onClear: () => void;
  onSelectAll?: () => void;
  total: number;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const [pending, setPending] = useState<Pending>(null);
  const [text, setText] = useState("");
  const [app, setApp] = useState("");
  const n = ids.length;
  const plural = n === 1 ? "1 aparelho" : `${n} aparelhos`;

  const run = (action: typeof sendCommand, fields: Record<string, string>) =>
    new Promise<void>((resolve) =>
      start(async () => {
        const form = new FormData();
        ids.forEach((id) => form.append("deviceId", id));
        Object.entries(fields).forEach(([k, v]) => form.append(k, v));
        const r = await action(undefined, form);
        if (r?.error)
          toast.show({
            tone: "danger",
            title: "Não foi possível enviar",
            message: r.error,
          });
        else if (r?.ok) {
          const [title, ...rest] = r.ok.split(/: |\. /);
          toast.show({
            tone: "success",
            title,
            message: rest.join(". ") || undefined,
          });
          setPending(null);
        }
        resolve();
      }),
    );

  return (
    <div className={s.bulk} role="region" aria-label="Aparelhos selecionados">
      <strong className={s.bulkCount}>
        {n === 1 ? "1 selecionado" : `${n} selecionados`}
      </strong>
      <Menu
        label="Aplicar perfil"
        align="start"
        trigger={
          <Button
            variant="secondary"
            size="sm"
            iconEnd="seta-baixo"
            loading={busy && pending?.kind === "profile"}
          >
            Aplicar perfil
          </Button>
        }
      >
        <MenuLabel>Perfil para {plural}</MenuLabel>
        {profiles.map((p) => (
          <MenuItem
            key={p.id}
            onSelect={() =>
              setPending({ kind: "profile", id: p.id, name: p.name })
            }
          >
            {p.name}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          onSelect={() =>
            setPending({ kind: "profile", id: NONE, name: "sem perfil" })
          }
        >
          Sem perfil (configuração local)
        </MenuItem>
      </Menu>
      <Menu
        label="Enviar comando"
        align="start"
        trigger={
          <Button variant="secondary" size="sm" iconEnd="seta-baixo">
            Enviar comando
          </Button>
        }
      >
        <MenuItem
          icon="seguranca"
          onSelect={() => run(sendCommand, { type: "lock" })}
        >
          Bloquear tela
        </MenuItem>
        <MenuItem
          icon="captura"
          onSelect={() => run(sendCommand, { type: "screenshot" })}
        >
          Captura de tela
        </MenuItem>
        <MenuItem
          icon="mensagem"
          onSelect={() => setPending({ kind: "message" })}
        >
          Enviar mensagem
        </MenuItem>
        <MenuItem
          icon="aplicativos"
          onSelect={() => setPending({ kind: "install" })}
        >
          Instalar app
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          icon="reiniciar"
          danger
          onSelect={() => setPending({ kind: "reboot" })}
        >
          Reiniciar
        </MenuItem>
      </Menu>
      <span className={s.bulkEnd}>
        {onSelectAll && (
          <Button variant="tertiary" size="sm" onClick={onSelectAll}>
            Selecionar todos ({total})
          </Button>
        )}
        <Button variant="tertiary" size="sm" onClick={onClear}>
          Limpar seleção
        </Button>
      </span>

      <ConfirmDialog
        open={pending?.kind === "reboot"}
        onOpenChange={(o) => !o && setPending(null)}
        tone="danger"
        title={`Reiniciar ${plural}?`}
        description="Os aparelhos selecionados reiniciam assim que receberem o comando, em até 30 segundos."
        confirmLabel="Reiniciar"
        onConfirm={() => run(sendCommand, { type: "reboot" })}
      />
      <ConfirmDialog
        open={pending?.kind === "profile"}
        onOpenChange={(o) => !o && setPending(null)}
        tone="primary"
        title={
          pending?.kind === "profile"
            ? pending.id === NONE
              ? `Tirar o perfil de ${plural}?`
              : `Aplicar ${pending.name} em ${plural}?`
            : ""
        }
        description={
          pending?.kind === "profile" && pending.id === NONE
            ? "Os aparelhos voltam a usar a configuração feita neles."
            : "A configuração chega aos aparelhos no próximo contato."
        }
        confirmLabel="Aplicar"
        onConfirm={() =>
          pending?.kind === "profile"
            ? run(bulkAssignProfile, { profileId: pending.id })
            : Promise.resolve()
        }
      />
      <Modal
        open={pending?.kind === "message"}
        onOpenChange={(o) => !o && setPending(null)}
        title={`Mensagem para ${plural}`}
        description="Fica na tela até tocarem em OK."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              icon="mensagem"
              loading={busy}
              disabled={!text.trim()}
              onClick={() =>
                run(sendCommand, { type: "message", text }).then(() =>
                  setText(""),
                )
              }
            >
              Enviar
            </Button>
          </>
        }
      >
        <Field label="Mensagem" hint={`${text.length} de ${MESSAGE_MAX}`}>
          <Textarea
            value={text}
            maxLength={MESSAGE_MAX}
            rows={4}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </Modal>
      <Modal
        open={pending?.kind === "install"}
        onOpenChange={(o) => !o && setPending(null)}
        title={`Instalar app em ${plural}`}
        description="Instala a versão mais nova do repositório da empresa."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={!app}
              onClick={() => run(sendCommand, { type: "install_app", app })}
            >
              Instalar
            </Button>
          </>
        }
      >
        {repo.length === 0 ? (
          <p className={s.muted}>
            O repositório de apps da empresa está vazio. Envie um app em Apps.
          </p>
        ) : (
          <Field label="App">
            <Select value={app} onChange={(e) => setApp(e.target.value)}>
              <option value="" disabled>
                Escolha o app
              </option>
              {repo.map((a) => (
                <option key={a.packageName} value={a.packageName}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </Modal>
    </div>
  );
}
