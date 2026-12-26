import type { Json } from "@/lib/api";

/*
  Regras do editor da configuração do kiosk (mesmo formato do app), sem tela: os padrões, a mistura perfil + ajustes,
  o PIN (o servidor manda "<definido>" no lugar do hash e o PIN nunca volta) e a diferença em relação ao perfil.
*/

export type Cfg = Record<string, Json>;
export type PinMode = "device" | "keep" | "set" | "none";

export const DEFAULTS: Cfg = {
  kiosk: {
    enabled: true,
    mode: "apps",
    app: null,
    apps: [],
    relaunchDelaySec: 3,
    web: {
      url: "",
      reloadOnErrorSec: 15,
      inactivityReturnSec: 0,
      allowZoom: true,
      reloadButton: false,
      idleLogoutMin: 0,
      idleLogoutScanMin: 0,
    },
  },
  display: {
    keepScreenOn: true,
    brightness: null,
    dimAfterSec: 0,
    lowBatteryPercent: 15,
    lowBatteryMessage: "Troque a bateria antes de continuar a operação.",
    orientation: "auto",
    showStatusBar: false,
  },
  appearance: {
    title: "",
    backgroundColor: "#070E1A",
    textColor: "#FFFFFF",
    columns: 4,
  },
  security: {
    exitCorner: "bottom_right",
    exitTaps: 5,
    allowNotifications: false,
    allowPowerMenu: true,
    disableLockScreen: true,
    blockFactoryReset: true,
    blockSafeBoot: true,
    blockUsbFileTransfer: false,
    blockDebugging: false,
    systemSettingsShortcuts: true,
    reportLocation: true,
  },
};

export const isObj = (v: unknown): v is Cfg =>
  !!v && typeof v === "object" && !Array.isArray(v);

export function deepMerge(base: Cfg, over: Cfg): Cfg {
  const out: Cfg = structuredClone(base);
  for (const [k, v] of Object.entries(over ?? {})) {
    if (isObj(v) && isObj(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

export function setPath(obj: Cfg, path: string, value: unknown): Cfg {
  const copy = structuredClone(obj);
  const keys = path.split(".");
  let cur = copy;
  for (const k of keys.slice(0, -1)) cur = cur[k] ??= {};
  cur[keys[keys.length - 1]] = value;
  return copy;
}

export const getPath = (obj: Cfg, path: string): Json =>
  path.split(".").reduce((o: Json, key) => o?.[key], obj);

export function initialPinMode(cfg: Cfg | null): PinMode {
  const sec = cfg?.security;
  if (!sec || !("pinHash" in sec)) return "device";
  if (sec.pinHash === null) return "none";
  return "keep";
}

/** Configuração editada → JSON enviado ao servidor (o PIN conforme o modo escolhido). */
export function output(cfg: Cfg, pinMode: PinMode, pin: string): Cfg {
  const out = structuredClone(cfg);
  out.schema = 1;
  delete out.security.pin;
  delete out.security.pinHash;
  if (pinMode === "keep") out.security.pinHash = "<definido>";
  if (pinMode === "none") out.security.pinHash = null;
  if (pinMode === "set") out.security.pin = pin;
  return out;
}

/** Folhas de `cur` diferentes de `base` (listas comparadas inteiras, como no merge do app). */
export function diff(cur: unknown, base: unknown): unknown {
  if (isObj(cur) && isObj(base)) {
    const out: Cfg = {};
    for (const k of new Set([...Object.keys(cur), ...Object.keys(base)])) {
      if (!(k in cur)) continue;
      const d = diff(cur[k], base[k]);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return JSON.stringify(cur) === JSON.stringify(base) ? undefined : cur;
}

export function paths(obj: Cfg, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    isObj(v) ? paths(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

export function withoutPin(cfg: Cfg): Cfg {
  const c = structuredClone(cfg);
  delete c.schema;
  if (c.security) {
    delete c.security.pin;
    delete c.security.pinHash;
  }
  return c;
}

/** Nome legível de cada campo (para a lista "diferente do perfil"). */
export const FIELD_LABEL: Record<string, string> = {
  "kiosk.enabled": "Kiosk ligado",
  "kiosk.mode": "Modo",
  "kiosk.app": "App único",
  "kiosk.apps": "Apps da grade",
  "kiosk.relaunchDelaySec": "Reabrir o app",
  "kiosk.web.url": "Site",
  "kiosk.web.reloadOnErrorSec": "Recarregar após erro",
  "kiosk.web.inactivityReturnSec": "Voltar à página inicial",
  "kiosk.web.idleLogoutMin": "Desconectar operador parado",
  "kiosk.web.idleLogoutScanMin": "Desconectar operador parado na bipagem",
  "kiosk.web.allowZoom": "Zoom",
  "kiosk.web.reloadButton": "Botão de recarregar",
  "display.keepScreenOn": "Manter a tela ligada",
  "display.brightness": "Brilho",
  "display.dimAfterSec": "Escurecer após inatividade",
  "display.lowBatteryPercent": "Aviso de bateria fraca",
  "display.lowBatteryMessage": "Mensagem de bateria fraca",
  "display.orientation": "Orientação",
  "display.showStatusBar": "Barra de status",
  "appearance.title": "Título",
  "appearance.backgroundColor": "Cor de fundo",
  "appearance.textColor": "Cor do texto",
  "appearance.columns": "Colunas da grade",
  "security.pin": "PIN",
  "security.pinHash": "PIN",
  "security.exitCorner": "Canto do gesto",
  "security.exitTaps": "Toques no canto",
  "security.allowNotifications": "Notificações",
  "security.allowPowerMenu": "Menu do botão de energia",
  "security.disableLockScreen": "Tela de bloqueio",
  "security.systemSettingsShortcuts": "Atalhos do Android",
  "security.reportLocation": "Enviar localização",
  "security.blockFactoryReset": "Reset de fábrica",
  "security.blockSafeBoot": "Modo de segurança",
  "security.blockUsbFileTransfer": "Transferência via USB",
  "security.blockDebugging": "Depuração USB",
};
