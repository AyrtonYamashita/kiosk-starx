"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Button,
  Checkbox,
  Icon,
  Input,
  Radio,
  Segmented,
  Select,
  Slider,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  type IconName,
} from "@/ds";
import type { CatalogApp, Json } from "@/lib/api";
import {
  DEFAULTS,
  FIELD_LABEL,
  deepMerge,
  diff,
  getPath,
  initialPinMode,
  output,
  paths,
  setPath,
  withoutPin,
  type Cfg,
  type PinMode,
} from "./configModel";
import { JsonField, checkJson } from "./JsonField";
import s from "./ConfigEditor.module.css";

/** abas próprias e as que quem usa o editor acrescenta depois do JSON (como Identidade, no aparelho) */
type TabId = string;
export type ExtraTab = {
  value: string;
  label: string;
  icon: IconName;
  content: ReactNode;
};

/** Linha de ajuste (Proto-Perfis): título e explicação à esquerda, controle à direita. */
export function Setting({
  label,
  hint,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={s.row}>
      <div className={s.text}>
        <span className={s.label}>{label}</span>
        {hint && <span className={s.hint}>{hint}</span>}
      </div>
      <div className={s.control}>{children}</div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.group}>
      <h3 className={s.groupTitle}>{title}</h3>
      {children}
    </section>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <span className={s.color}>
      <input
        type="color"
        className={s.swatch}
        value={value.slice(0, 7)}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        aria-label={`${label}, seletor de cor`}
      />
      <Input
        mono
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
        aria-label={`${label}, código da cor`}
        maxLength={9}
      />
    </span>
  );
}

/** Ordem dos apps na grade: arrastar pela alça, ou setas para cima e para baixo com a alça em foco. */
function GridOrder({
  apps,
  labelOf,
  onChange,
}: {
  apps: string[];
  labelOf: (p: string) => string;
  onChange: (v: string[]) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= apps.length || from === to) return;
    const next = [...apps];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  };
  if (apps.length === 0)
    return (
      <p className={s.empty}>Nenhum app na grade: marque os apps acima.</p>
    );
  return (
    <ol className={s.order}>
      {apps.map((p, i) => (
        <li
          key={p}
          className={s.orderItem}
          data-dragging={drag === i || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            if (drag !== null && drag !== i) {
              move(drag, i);
              setDrag(i);
            }
          }}
          onDrop={(e) => e.preventDefault()}
        >
          <span
            className={s.grip}
            draggable
            tabIndex={0}
            role="button"
            aria-label={`Mover ${labelOf(p)}, posição ${i + 1} (setas para cima e para baixo)`}
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setDrag(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                move(i, i - 1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                move(i, i + 1);
              }
            }}
          >
            <Icon name="arrastar" size={16} />
          </span>
          <span className={s.orderN}>{i + 1}</span>
          <span className={s.appText}>
            <span className={s.appName}>{labelOf(p)}</span>
            <span className={s.appPkg}>{p}</span>
          </span>
          <Button
            variant="tertiary"
            size="sm"
            icon="fechar"
            iconOnly
            label={`Tirar ${labelOf(p)} da grade`}
            onClick={() => onChange(apps.filter((x) => x !== p))}
          />
        </li>
      ))}
    </ol>
  );
}

const CORNERS = [
  ["top_left", "Superior esquerdo"],
  ["top_right", "Superior direito"],
  ["bottom_left", "Inferior esquerdo"],
  ["bottom_right", "Inferior direito"],
] as const;

/**
 * Editor da configuração do kiosk (Proto-Perfis: abas Kiosk, Tela, Segurança e JSON, em linhas de ajuste). Gera um
 * JSON completo no campo oculto `name`. Com `base` (o perfil), mostra perfil + `initial` (os ajustes do aparelho) e
 * o campo oculto recebe só o que difere do perfil: mudar o site de um aparelho grava só `kiosk.web.url`.
 */
export function ConfigEditor({
  name,
  initial,
  catalog,
  hasExistingPin,
  base,
  repo,
  managedField,
  extraTabs = [],
  onChangedFields,
  initialTab = "kiosk",
  onState,
}: {
  name: string;
  initial: Cfg | null;
  catalog: CatalogApp[];
  hasExistingPin: boolean;
  base?: Cfg | null;
  /** apps do repositório (perfil): a lista dos modos App único e Grade de apps vem daqui */
  repo?: { packageName: string; label: string; version: string | null }[];
  /** nome do campo oculto com os apps gerenciados (perfil): os do repositório escolhidos no modo */
  managedField?: string;
  /** abas a mais, depois do JSON; os campos delas devem ter o estado fora do editor (aba fechada sai da tela) */
  extraTabs?: ExtraTab[];
  /** com base: avisa os campos diferentes do perfil sempre que mudam (quem usa mostra como quiser) */
  onChangedFields?: (fields: string[]) => void;
  /** aba aberta ao montar (ex.: a de identificação num perfil novo) */
  initialTab?: string;
  /** a cada mudança: o JSON que vai no formulário e se o texto da aba JSON está inválido (quem usa mostra "não salvo") */
  onState?: (state: { out: string; jsonInvalid: boolean }) => void;
}) {
  const overrideMode = base !== undefined;
  const baseFull = useMemo(
    () => withoutPin(deepMerge(DEFAULTS, base ?? {})),
    [base],
  );
  const [cfg, setCfg] = useState<Cfg>(() => {
    const start = deepMerge(
      DEFAULTS,
      overrideMode ? deepMerge(base ?? {}, initial ?? {}) : (initial ?? {}),
    );
    delete start.schema;
    return start;
  });
  const [pinMode, setPinMode] = useState<PinMode>(() =>
    initialPinMode(initial),
  );
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<TabId>(initialTab);
  const [jsonText, setJsonText] = useState("");

  const set = (path: string, value: unknown) =>
    setCfg((c) => setPath(c, path, value));
  const full = useMemo(() => output(cfg, pinMode, pin), [cfg, pinMode, pin]);
  // ajustes do aparelho: só o que difere do perfil (o PIN só se for trocado ou removido aqui)
  const changes = useMemo(() => {
    if (!overrideMode) return null;
    const d = (diff(withoutPin(cfg), baseFull) as Cfg | undefined) ?? {};
    if (pinMode !== "device") {
      d.security = { ...(d.security ?? {}) };
      if (pinMode === "set") d.security.pin = pin;
      if (pinMode === "none") d.security.pinHash = null;
      if (pinMode === "keep") d.security.pinHash = "<definido>";
    }
    return d;
  }, [overrideMode, cfg, baseFull, pinMode, pin]);
  const out = changes ?? full;
  const outText = JSON.stringify(out);
  const changedFields = changes
    ? [...new Set(paths(changes).map((p) => FIELD_LABEL[p] ?? p))]
    : [];
  const changedKey = changedFields.join("|");
  useEffect(() => {
    onChangedFields?.(changedKey ? changedKey.split("|") : []);
  }, [changedKey, onChangedFields]);
  const k = cfg.kiosk;
  const d = cfg.display;
  const a = cfg.appearance;
  const sec = cfg.security;
  const labelOf = (p: string) =>
    repo?.find((r) => r.packageName === p)?.label ??
    catalog.find((c) => c.package === p)?.label ??
    p;
  // lista dos modos App único e Grade: o repositório (perfil) ou, sem ele, os apps vistos nos aparelhos (ajustes do aparelho)
  const choices: { pkg: string; label: string; version: string | null }[] = repo
    ? repo.map((r) => ({
        pkg: r.packageName,
        label: r.label,
        version: r.version,
      }))
    : catalog
        .filter((c) => !c.system)
        .map((c) => ({
          pkg: c.package,
          label: c.label ?? c.package,
          version: null,
        }));
  const managed: string[] = !repo
    ? []
    : k.mode === "app"
      ? repo.some((r) => r.packageName === k.app)
        ? [k.app as string]
        : []
      : k.mode === "apps"
        ? (k.apps as string[]).filter((x) =>
            repo.some((r) => r.packageName === x),
          )
        : [];
  const source = repo ? "repositório" : "aparelhos";
  const emptyChoices = repo
    ? "O repositório está vazio: envie APKs na página Apps."
    : "Nenhum app visto nos aparelhos ainda.";

  const toggle = (path: string, label: string, hint?: string) => (
    <Switch
      end
      className={s.switchRow}
      label={label}
      hint={hint}
      checked={!!getPath(cfg, path)}
      onChange={(e) => set(path, e.target.checked)}
    />
  );
  const num = (
    path: string,
    label: string,
    unit: string,
    opts: { min?: number; max?: number; hint?: string; value?: number } = {},
  ) => (
    <Setting label={label} hint={opts.hint}>
      <Input
        type="number"
        inputMode="numeric"
        min={opts.min ?? 0}
        max={opts.max}
        value={opts.value ?? (getPath(cfg, path) as number) ?? 0}
        onChange={(e) => set(path, Number(e.target.value))}
        aria-label={label}
        end={<span className={s.unit}>{unit}</span>}
        controlClassName={s.num}
      />
    </Setting>
  );

  function jsonFromForm() {
    const view = structuredClone(full);
    if (view.security?.pin) view.security.pin = "••••";
    return JSON.stringify(view, null, 2);
  }
  /** JSON editado → formulário (só quando é válido; o formulário fica com os últimos valores válidos). */
  function applyJson(text: string) {
    try {
      const parsed = JSON.parse(text);
      if (!isObjJson(parsed)) return;
      const next = deepMerge(DEFAULTS, parsed);
      delete next.schema;
      const ps = (parsed.security ?? {}) as Cfg;
      if (typeof ps.pin === "string" && ps.pin !== "••••") {
        setPinMode("set");
        setPin(ps.pin);
      } else if (!("pinHash" in ps) && !("pin" in ps)) setPinMode("device");
      else if (ps.pinHash === null) setPinMode("none");
      else if (ps.pinHash === "<definido>")
        setPinMode(hasExistingPin ? "keep" : "device");
      delete next.security.pin;
      delete next.security.pinHash;
      setCfg(next);
    } catch {
      // inválido: o aviso embaixo do editor mostra o erro
    }
  }
  const jsonCheck = tab === "json" ? checkJson(jsonText) : null;
  const jsonError = !!jsonCheck && !jsonCheck.ok;
  useEffect(() => {
    onState?.({ out: outText, jsonInvalid: jsonError });
  }, [outText, jsonError, onState]);

  const pinOptions: { value: PinMode; label: string }[] = [
    {
      value: "device",
      label: overrideMode
        ? "Seguir o PIN do perfil"
        : "Não mexer no PIN dos aparelhos",
    },
    ...(hasExistingPin
      ? [{ value: "keep" as PinMode, label: "Manter o PIN definido" }]
      : []),
    { value: "set", label: hasExistingPin ? "Trocar o PIN" : "Definir um PIN" },
    { value: "none", label: "Sem PIN" },
  ];

  return (
    <div className={s.editor}>
      <input type="hidden" name={name} value={outText} />
      {managedField &&
        managed.map((m) => (
          <input key={m} type="hidden" name={managedField} value={m} />
        ))}
      <Tabs
        value={tab}
        onValueChange={(v) => {
          if (v === "json") setJsonText(jsonFromForm());
          setTab(v as TabId);
        }}
      >
        <TabList aria-label="Seções da configuração" flush>
          <Tab value="kiosk" icon="kiosk">
            Kiosk
          </Tab>
          <Tab value="tela" icon="celular">
            Tela
          </Tab>
          <Tab value="seguranca" icon="seguranca">
            Segurança
          </Tab>
          <Tab value="json" icon="arquivo">
            JSON
          </Tab>
          {extraTabs.map((t) => (
            <Tab key={t.value} value={t.value} icon={t.icon}>
              {t.label}
            </Tab>
          ))}
        </TabList>

        <TabPanel value="kiosk" className={s.panel}>
          {toggle(
            "kiosk.enabled",
            "Modo kiosk",
            "Trava o aparelho no que a configuração define.",
          )}
          <Setting
            label="Modo de operação"
            hint="O que o aparelho abre ao ligar."
          >
            <Segmented
              label="Modo de operação"
              value={k.mode as string}
              onChange={(v) => set("kiosk.mode", v)}
              options={[
                { value: "web", label: "Site", icon: "globo" },
                { value: "app", label: "App único", icon: "celular" },
                { value: "apps", label: "Grade", icon: "aplicativos" },
              ]}
            />
          </Setting>

          {k.mode === "web" && (
            <>
              <Setting
                label="Endereço do site"
                hint="Página aberta em tela cheia."
              >
                <Input
                  mono
                  value={k.web.url}
                  placeholder="https://"
                  onChange={(e) => set("kiosk.web.url", e.target.value.trim())}
                  aria-label="Endereço do site"
                />
              </Setting>
              {num(
                "kiosk.web.inactivityReturnSec",
                "Voltar à página inicial após inatividade",
                "s",
                {
                  max: 86400,
                  hint: "Sem toque por esse tempo, volta ao início. 0 = nunca.",
                },
              )}
              {num("kiosk.web.reloadOnErrorSec", "Recarregar após erro", "s", {
                max: 3600,
                hint: "Tenta abrir a página de novo depois desse tempo. 0 = nunca.",
              })}
              {toggle(
                "kiosk.web.allowZoom",
                "Permitir zoom",
                "Deixa dar zoom com o gesto de pinça.",
              )}
              {toggle(
                "kiosk.web.reloadButton",
                "Botão de recarregar a página",
                "Mostra um botão para recarregar no kiosk.",
              )}
            </>
          )}

          {k.mode === "app" && (
            <>
              <Setting
                label="Aplicativo"
                hint={`Único app liberado no aparelho. Lista do ${source}.`}
              >
                <div
                  className={s.choiceList}
                  role="radiogroup"
                  aria-label="App do kiosk"
                >
                  {choices.map((c) => (
                    <Radio
                      key={c.pkg}
                      name={`${name}-app`}
                      checked={k.app === c.pkg}
                      onChange={() => set("kiosk.app", c.pkg)}
                      label={c.label}
                      hint={[c.version ? `v${c.version}` : null, c.pkg]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  ))}
                  {choices.length === 0 && (
                    <p className={s.empty}>{emptyChoices}</p>
                  )}
                  {k.app && !choices.some((c) => c.pkg === k.app) && (
                    <p className={s.empty}>App atual fora da lista: {k.app}</p>
                  )}
                </div>
              </Setting>
              {num(
                "kiosk.relaunchDelaySec",
                "Reabrir o app depois de fechar",
                "s",
                { max: 300, hint: "0 = nunca." },
              )}
            </>
          )}

          {k.mode === "apps" && (
            <>
              <Setting
                label="Aplicativos na grade"
                hint={`Marque os que entram na grade. Lista do ${source}.`}
              >
                <div className={s.choiceList}>
                  {choices.map((c) => {
                    const on = (k.apps as string[]).includes(c.pkg);
                    return (
                      <Checkbox
                        key={c.pkg}
                        checked={on}
                        onChange={() =>
                          set(
                            "kiosk.apps",
                            on
                              ? (k.apps as string[]).filter((x) => x !== c.pkg)
                              : [...(k.apps as string[]), c.pkg],
                          )
                        }
                        label={c.label}
                        hint={[c.version ? `v${c.version}` : null, c.pkg]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                    );
                  })}
                  {choices.length === 0 && (
                    <p className={s.empty}>{emptyChoices}</p>
                  )}
                </div>
              </Setting>
              <Setting
                label="Ordem na grade"
                hint="Arraste pela alça, ou use as setas com a alça em foco."
              >
                <GridOrder
                  apps={k.apps as string[]}
                  labelOf={labelOf}
                  onChange={(v) => set("kiosk.apps", v)}
                />
              </Setting>
              {num(
                "kiosk.relaunchDelaySec",
                "Reabrir o app depois de fechar",
                "s",
                { max: 300, hint: "0 = nunca." },
              )}
            </>
          )}

          {k.mode !== "web" && (
            <Group title="Aparência">
              <Setting label="Título" hint="Aparece no topo da tela do kiosk.">
                <Input
                  value={a.title}
                  maxLength={80}
                  onChange={(e) => set("appearance.title", e.target.value)}
                  aria-label="Título"
                />
              </Setting>
              {num("appearance.columns", "Colunas da grade", "col.", {
                min: 2,
                max: 8,
                hint: "Quantos ícones por linha, de 2 a 8.",
              })}
              <Setting label="Cor de fundo">
                <ColorField
                  label="Cor de fundo"
                  value={a.backgroundColor}
                  onChange={(v) => set("appearance.backgroundColor", v)}
                />
              </Setting>
              <Setting label="Cor do texto">
                <ColorField
                  label="Cor do texto"
                  value={a.textColor}
                  onChange={(v) => set("appearance.textColor", v)}
                />
              </Setting>
            </Group>
          )}
        </TabPanel>

        <TabPanel value="tela" className={s.panel}>
          {toggle(
            "display.keepScreenOn",
            "Manter a tela ligada",
            k.mode === "web"
              ? "No modo site a tela fica sempre ligada (app 0.5.5 ou mais novo), para não perder a conexão."
              : "Impede que o aparelho apague a tela.",
          )}
          {toggle(
            "display.showStatusBar",
            "Barra de status",
            "Mostra a barra do Android no topo.",
          )}
          {num("display.dimAfterSec", "Escurecer após inatividade", "s", {
            max: 86400,
            value: (d.dimAfterSec as number) ?? 0,
            hint: "Sem toque por esse tempo, o brilho cai para 1%. A tela não apaga e o primeiro toque devolve o brilho. 0 = nunca.",
          })}
          <Setting label="Orientação" hint="Posição da tela em uso.">
            <Segmented
              label="Orientação da tela"
              value={d.orientation as string}
              onChange={(v) => set("display.orientation", v)}
              options={[
                { value: "auto", label: "Automática" },
                { value: "portrait", label: "Retrato" },
                { value: "landscape", label: "Paisagem" },
              ]}
            />
          </Setting>
          {/* brilho fixo: o interruptor liga em 80% e o controle aparece embaixo */}
          <Switch
            end
            className={s.switchRow}
            label="Brilho fixo"
            hint="Mantém o brilho num valor só."
            checked={d.brightness !== null}
            onChange={(e) =>
              set("display.brightness", e.target.checked ? 80 : null)
            }
          />
          {d.brightness !== null && (
            <Setting label="Nível do brilho">
              <Slider
                label="Nível do brilho"
                value={d.brightness as number}
                min={0}
                max={100}
                format={(v) => `${v}%`}
                onChange={(v) => set("display.brightness", v)}
              />
            </Setting>
          )}
          <Group title="Bateria">
            {num(
              "display.lowBatteryPercent",
              "Avisar com a bateria fraca",
              "%",
              {
                max: 50,
                value: (d.lowBatteryPercent as number) ?? 15,
                hint: "Sem carregar e nesse nível, o aviso abre por cima de qualquer tela; repete a cada 5% a menos. 0 = nunca.",
              },
            )}
            <Setting label="Mensagem do aviso">
              <Input
                value={(d.lowBatteryMessage as string) ?? ""}
                maxLength={200}
                onChange={(e) =>
                  set("display.lowBatteryMessage", e.target.value)
                }
                aria-label="Mensagem do aviso de bateria fraca"
              />
            </Setting>
          </Group>
        </TabPanel>

        <TabPanel value="seguranca" className={s.panel}>
          <Setting
            label="PIN de administrador"
            hint="Pedido para abrir a área do administrador no aparelho."
          >
            <div
              className={s.choiceList}
              role="radiogroup"
              aria-label="PIN de administrador"
            >
              {pinOptions.map((o) => (
                <Radio
                  key={o.value}
                  name={`${name}-pin`}
                  checked={pinMode === o.value}
                  onChange={() => setPinMode(o.value)}
                  label={o.label}
                />
              ))}
            </div>
          </Setting>
          {pinMode === "set" && (
            <Setting
              label="PIN"
              hint="De 4 a 32 caracteres; só números abre o teclado numérico."
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={pin}
                minLength={4}
                maxLength={32}
                required
                onChange={(e) => setPin(e.target.value)}
                aria-label="PIN"
              />
            </Setting>
          )}
          <Setting
            label="Canto do gesto"
            hint="Toques seguidos nesse canto abrem a área do administrador."
          >
            <Select
              value={sec.exitCorner as string}
              onChange={(e) => set("security.exitCorner", e.target.value)}
              aria-label="Canto do gesto"
            >
              {CORNERS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Setting>
          {num("security.exitTaps", "Toques no canto", "toques", {
            min: 3,
            max: 10,
            hint: "De 3 a 10.",
          })}
          <Group title="Durante o kiosk">
            {toggle("security.allowNotifications", "Notificações")}
            {toggle("security.allowPowerMenu", "Menu do botão de energia")}
            {toggle(
              "security.disableLockScreen",
              "Desativar a tela de bloqueio",
            )}
            {toggle(
              "security.systemSettingsShortcuts",
              "Atalhos do Android na administração",
            )}
            {toggle(
              "security.reportLocation",
              "Enviar a localização ao painel",
            )}
          </Group>
          <Group title="Restrições do aparelho">
            {toggle(
              "security.blockFactoryReset",
              "Bloquear o reset de fábrica",
            )}
            {toggle("security.blockSafeBoot", "Bloquear o modo de segurança")}
            {toggle(
              "security.blockUsbFileTransfer",
              "Bloquear a transferência via USB",
            )}
            {toggle("security.blockDebugging", "Bloquear a depuração USB")}
          </Group>
        </TabPanel>

        <TabPanel value="json" className={s.panel}>
          <p className={s.hint}>
            Todas as abas em um só JSON. Edições válidas atualizam o formulário;
            com erro, o formulário fica com os últimos valores válidos. Tempos
            em segundos, 0 = nunca.
          </p>
          <JsonField
            value={jsonText}
            onChange={(v) => {
              setJsonText(v);
              applyJson(v);
            }}
            label="Configuração em JSON"
            okText="JSON válido, sincronizado com o formulário"
            minRows={12}
            maxRows={28}
            end={
              <>
                <Button
                  variant="tertiary"
                  size="sm"
                  disabled={jsonError}
                  onClick={() => {
                    try {
                      setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2));
                    } catch {
                      // inválido: o botão fica desligado
                    }
                  }}
                >
                  Formatar
                </Button>
                <Button variant="tertiary" size="sm" icon="sincronizar" onClick={() => setJsonText(jsonFromForm())}>
                  Refazer do formulário
                </Button>
              </>
            }
          />
        </TabPanel>
        {extraTabs.map((t) => (
          <TabPanel key={t.value} value={t.value} className={s.panel}>
            {t.content}
          </TabPanel>
        ))}
      </Tabs>
    </div>
  );
}

const isObjJson = (v: unknown): v is Record<string, Json> =>
  !!v && typeof v === "object" && !Array.isArray(v);
