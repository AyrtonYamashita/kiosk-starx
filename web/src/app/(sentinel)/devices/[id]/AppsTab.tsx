"use client";

import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Icon,
  Menu,
  MenuItem,
  Modal,
  SearchInput,
  Select,
  Switch,
  useToast,
  type Tone,
} from "@/ds";
import { sendCommand } from "@/lib/actions";
import type { DeviceDetail, RepoApp } from "@/lib/api";
import { ago } from "@/lib/format";
import s from "./device.module.css";

/** O próprio app do Sentinel no aparelho: não sai pela lista. */
const KIOSK_PACKAGE = "com.pstarx.kiosk";

type Row = {
  pkg: string;
  label: string;
  version: string | null;
  system: boolean;
  installed: boolean;
  status: { tone: Tone; text: string; title?: string } | null;
  /** versão mais nova do repositório, quando a instalada está atrás */
  update: { code: number; name: string | null } | null;
};

/**
 * Apps do aparelho (Proto-Dispositivo, aba Apps): cada app com a versão e, se ele está no repositório do painel, a
 * situação (atualizado, desatualizado, instalando, erro). Os apps que o perfil mantém e ainda não chegaram aparecem
 * como "Instalando". Instalar do repositório, atualizar e remover saem daqui (comando, chega em até 30 s).
 */
export function AppsTab({
  device,
  repo,
}: {
  device: DeviceDetail;
  repo: RepoApp[];
}) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [showSystem, setShowSystem] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const managed = new Set(device.managedApps);
    const seen = new Set<string>();
    for (const a of device.apps) {
      seen.add(a.packageName);
      const r = repo.find((x) => x.packageName === a.packageName);
      const latest = r?.versions[0];
      const err = device.managedStatus[a.packageName]?.error;
      const behind = !!latest && (a.versionCode ?? 0) < latest.versionCode;
      out.push({
        pkg: a.packageName,
        label: a.label ?? r?.label ?? a.packageName,
        version:
          a.versionName ??
          (a.versionCode != null ? String(a.versionCode) : null),
        system: !!a.system,
        installed: true,
        status: err
          ? { tone: "danger", text: "Erro", title: err }
          : !latest
            ? null
            : behind
              ? {
                  tone: "warning",
                  text: managed.has(a.packageName)
                    ? "Atualizando"
                    : "Desatualizado",
                  title: `A mais nova é a ${latest.versionName ?? latest.versionCode}`,
                }
              : { tone: "success", text: "Atualizado" },
        update:
          behind && latest
            ? { code: latest.versionCode, name: latest.versionName }
            : null,
      });
    }
    // gerenciados pelo perfil que ainda não estão no aparelho
    for (const pkg of device.managedApps) {
      if (seen.has(pkg)) continue;
      const r = repo.find((x) => x.packageName === pkg);
      const err = device.managedStatus[pkg]?.error;
      out.push({
        pkg,
        label: r?.label ?? pkg,
        version: r?.versions[0]?.versionName ?? null,
        system: false,
        installed: false,
        status: err
          ? { tone: "danger", text: "Erro", title: err }
          : { tone: "info", text: "Instalando" },
        update: null,
      });
    }
    // primeiro os do repositório (os que o painel cuida), depois por nome
    return out.sort(
      (a, b) =>
        Number(!a.status) - Number(!b.status) ||
        a.label.localeCompare(b.label, "pt-BR"),
    );
  }, [device, repo]);

  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (showSystem || !r.system) &&
      (!q ||
        r.label.toLowerCase().includes(q) ||
        r.pkg.toLowerCase().includes(q)),
  );
  const systemCount = rows.filter((r) => r.system).length;

  const send = async (
    fields: Record<string, string>,
    title: string,
    message: string,
  ) => {
    setBusy(true);
    const form = new FormData();
    form.append("deviceId", device.id);
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    const r = await sendCommand(undefined, form);
    setBusy(false);
    if (r?.error) {
      toast.show({
        tone: "danger",
        title: "Não foi possível enviar",
        message: r.error,
      });
      return false;
    }
    toast.show({ tone: "success", title, message });
    return true;
  };

  return (
    <section className={s.section} aria-labelledby="apps-title">
      <div className={s.sectionHead}>
        <h2 id="apps-title" className={s.sectionTitle}>
          Apps
        </h2>
        <Modal
          open={installOpen}
          onOpenChange={(o) => {
            setInstallOpen(o);
            if (!o) setChoice("");
          }}
          title="Instalar app do repositório"
          description="Instala sem pedir nada na tela do aparelho. Uma versão mais velha que a instalada é ignorada."
          size="sm"
          trigger={
            <Button
              variant="secondary"
              size="sm"
              icon="baixar"
              disabled={!repo.length}
              title={
                repo.length ? undefined : "O repositório está vazio (menu Apps)"
              }
            >
              Instalar app
            </Button>
          }
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setInstallOpen(false)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button
                loading={busy}
                disabled={!choice}
                onClick={async () => {
                  const [pkg] = choice.split("@");
                  const label =
                    repo.find((a) => a.packageName === pkg)?.label ?? pkg;
                  if (
                    await send(
                      { type: "install_app", app: choice },
                      "Comando enviado",
                      `Instalar ${label} enviado para ${device.name}.`,
                    )
                  )
                    setInstallOpen(false);
                }}
              >
                Instalar
              </Button>
            </>
          }
        >
          <Field label="App e versão">
            <Select value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="" disabled>
                Escolha o app
              </option>
              {repo.map((a) => (
                <optgroup key={a.packageName} label={a.label}>
                  {a.versions.map((v, i) => (
                    <option
                      key={v.id}
                      value={`${a.packageName}@${v.versionCode}`}
                    >
                      {a.label} {v.versionName ?? ""} ({v.versionCode})
                      {i === 0 ? ", mais nova" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        </Modal>
      </div>

      {device.apps.length === 0 && device.managedApps.length === 0 ? (
        <EmptyState icon="aplicativos" title="Sem lista de apps">
          O aparelho ainda não enviou a lista de apps.
        </EmptyState>
      ) : (
        <>
          {rows.length > 8 && (
            <div className={s.appsTools}>
              <SearchInput
                aria-label="Buscar app ou pacote"
                placeholder="Buscar app ou pacote"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {systemCount > 0 && (
                <Switch
                  label={`Mostrar apps do sistema (${systemCount})`}
                  checked={showSystem}
                  onChange={(e) => setShowSystem(e.target.checked)}
                />
              )}
            </div>
          )}
          {shown.length === 0 ? (
            <p className={s.hint}>Nenhum app com esse nome.</p>
          ) : (
            <ul className={s.appList}>
              {shown.map((r) => {
                const removable =
                  r.installed && !r.system && r.pkg !== KIOSK_PACKAGE;
                return (
                  <li key={r.pkg} className={s.appRow}>
                    <span className={s.appTile} aria-hidden="true">
                      <Icon name="aplicativos" size={18} />
                    </span>
                    <span className={s.appText}>
                      <span className={s.appName} title={r.pkg}>
                        {r.label}
                      </span>
                      <span className={s.appVersion}>
                        {r.version ?? "—"}
                        {r.system && <span className={s.appTag}>sistema</span>}
                      </span>
                    </span>
                    {r.status && (
                      <Badge tone={r.status.tone} title={r.status.title}>
                        {r.status.text}
                      </Badge>
                    )}
                    {(removable || r.update) && (
                      <Menu
                        label={`Ações de ${r.label}`}
                        trigger={
                          <Button
                            variant="tertiary"
                            size="sm"
                            icon="mais-opcoes"
                            iconOnly
                            label={`Ações de ${r.label}`}
                          />
                        }
                      >
                        {r.update && (
                          <MenuItem
                            icon="baixar"
                            onSelect={() =>
                              void send(
                                {
                                  type: "install_app",
                                  app: `${r.pkg}@${r.update!.code}`,
                                },
                                "Comando enviado",
                                `Atualizar ${r.label} para a ${r.update!.name ?? r.update!.code} enviado para ${device.name}.`,
                              )
                            }
                          >
                            Atualizar para a {r.update.name ?? r.update.code}
                          </MenuItem>
                        )}
                        {removable && (
                          <MenuItem
                            icon="lixeira"
                            danger
                            onSelect={() => setRemoving(r)}
                          >
                            Remover do aparelho
                          </MenuItem>
                        )}
                      </Menu>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className={s.hint} suppressHydrationWarning>
            Lista enviada pelo aparelho {ago(device.appsUpdatedAt)}.
          </p>
        </>
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remover ${removing?.label ?? "o app"} deste aparelho?`}
        description="O app sai do aparelho e os dados dele são apagados."
        confirmLabel="Remover app"
        onConfirm={async () => {
          if (!removing) return;
          if (
            !(await send(
              { type: "uninstall_app", packageName: removing.pkg },
              "Comando enviado",
              `Remover ${removing.label} enviado para ${device.name}.`,
            ))
          )
            throw new Error("falhou");
        }}
      />
    </section>
  );
}
