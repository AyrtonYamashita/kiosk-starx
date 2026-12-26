"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { api, ApiError, apiAnon, apiLogin, apiMfa, apiRevokeToken, MFA_COOKIE, MFA_INFO_COOKIE, SESSION_COOKIE, TRUST_COOKIE, type CommandType, type DeviceRoute, type Enrollment, type OpsDetail, type RouteSchedule } from "./api";
import { TZ } from "./format";

export type FormState = { error?: string; ok?: string } | undefined;

function message(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  // redirect() lança um erro especial: precisa subir
  throw e;
}

// ---------------------------------------------------------------- sessão

const cookieBase = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

/** Login: erro de senha, ou bloqueio (retryAfterSec, contado a partir de "at", para a tela de bloqueio). */
export type LoginState = { error?: string; retryAfterSec?: number; at?: number; username?: string } | undefined;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const jar = await cookies();
  const username = String(form.get("username") ?? "");
  const result = await apiLogin(username, String(form.get("password") ?? ""), jar.get(TRUST_COOKIE)?.value);
  if ("error" in result) return { error: result.error, retryAfterSec: result.retryAfterSec, at: Date.now(), username };
  if (result.mfaRequired) {
    // etapa 2: sessão provisória no cookie (10 min) e a tela do código
    jar.set(MFA_COOKIE, result.token, { ...cookieBase, expires: new Date(result.expiresAt) });
    jar.set(
      MFA_INFO_COOKIE,
      JSON.stringify({ methods: result.methods, emailHint: result.emailHint, codeSent: result.codeSent, retryAfterSec: result.retryAfterSec, trustDays: result.trustDays, at: Date.now(), who: username.slice(0, 120) }),
      { ...cookieBase, expires: new Date(result.expiresAt) },
    );
    redirect("/login/verify");
  }
  // rotação: a sessão que o navegador tinha antes é encerrada no servidor
  const previous = (await cookies()).get(SESSION_COOKIE)?.value;
  if (previous) await apiRevokeToken(previous);
  (await cookies()).set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(result.expiresAt),
  });
  redirect("/");
}

export async function logout() {
  try {
    await api("/v1/admin/logout", { method: "POST" });
  } catch {
    // sessão já inválida: só apaga o cookie
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "As senhas novas não conferem." };
  try {
    await api("/v1/admin/password", { method: "POST", body: { current: String(form.get("current") ?? ""), next } });
    return { ok: "Senha alterada. As outras sessões foram encerradas." };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- aparelhos

export async function renameDevice(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { name: String(form.get("name") ?? "") } });
    revalidatePath(`/devices/${id}`);
    revalidatePath("/");
    revalidatePath("/operations");
    return { ok: "Nome salvo." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Coletor ou celular: celular não lê o SSW nem aparece no Acompanhamento. */
export async function setDeviceKind(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const kind = form.get("kind") === "phone" ? "phone" : "collector";
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { kind } });
    revalidatePath(`/devices/${id}`);
    revalidatePath("/");
    revalidatePath("/operations");
    return { ok: kind === "phone" ? "Agora é um celular: a leitura do SSW desliga no próximo contato." : "Agora é um coletor: a leitura do SSW liga no próximo contato." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Quem está com o aparelho (vazio = ninguém). */
export async function setAssignee(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const assignee = String(form.get("assignee") ?? "").trim();
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { assignee } });
    revalidatePath(`/devices/${id}`);
    revalidatePath("/");
    return { ok: assignee ? `Responsável: ${assignee}.` : "Aparelho sem responsável." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Número do chip digitado no painel (vazio = nenhum; vale o que o chip informar). */
export async function setPhoneNumber(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const phoneNumber = String(form.get("phoneNumber") ?? "").trim();
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { phoneNumber } });
    revalidatePath(`/devices/${id}`);
    return { ok: phoneNumber ? `Número: ${phoneNumber}.` : "Número apagado." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Identidade do celular (aba Identidade da configuração): usuário, número e franquia de dados, de uma vez. */
/**
 * Identidade do celular (aba Identidade da configuração): usuário e, por chip ("slot" repetido), número e franquia em
 * GB (aceita vírgula). Grava as linhas inteiras: o que ficar em branco sai.
 */
export async function setDeviceIdentity(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const assignee = String(form.get("assignee") ?? "").trim();
  const lines: Record<string, { number: string | null; planMb: number | null }> = {};
  for (const slot of form.getAll("slot").map(String)) {
    const number = String(form.get(`number-${slot}`) ?? "").trim() || null;
    const plan = String(form.get(`planGb-${slot}`) ?? "").trim().replace(",", ".");
    const gb = plan ? Number(plan) : null;
    if (gb !== null && !(gb > 0 && gb <= 10_000)) return { error: "Franquia inválida: use um número de GB maior que zero." };
    if (number && !/^[0-9+()\-. ]*$/.test(number)) return { error: "Número de telefone: só números, espaços, +, -, ( e )." };
    lines[slot] = { number, planMb: gb === null ? null : Math.round(gb * 1024) };
  }
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { assignee, lines } });
    revalidatePath(`/devices/${id}`);
    revalidatePath("/");
    return { ok: "Identidade salva." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Histórico de rotas: dias com rota e, com a data (AAAA-MM-DD), os pontos do dia. */
export async function getDeviceRoute(id: string, date: string | null): Promise<DeviceRoute | { error: string }> {
  try {
    return await api<DeviceRoute>(`/v1/admin/devices/${encodeURIComponent(id)}/route${date ? `?date=${encodeURIComponent(date)}` : ""}`);
  } catch (e) {
    return { error: message(e) };
  }
}

/** Expediente da gravação da rota (todos os celulares da empresa). */
export async function setRouteSchedule(_: FormState, form: FormData): Promise<FormState> {
  const hm = (v: FormDataEntryValue | null) => {
    const [h, m] = String(v ?? "").split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
  };
  const start = hm(form.get("start"));
  let end = hm(form.get("end"));
  // "00:00" no fim = até a meia-noite
  if (end === 0 && start > 0) end = 1440;
  const body: Omit<RouteSchedule, "tz"> = {
    on: form.get("on") === "1",
    days: form.getAll("days").map(Number).filter((d) => d >= 0 && d <= 6),
    start,
    end,
  };
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { error: "Informe o horário de início e de fim." };
  try {
    await api("/v1/admin/route-settings", { method: "PUT", body });
    revalidatePath("/devices/[id]", "page");
    return { ok: body.on ? "Expediente da rota salvo." : "Histórico de rotas desligado." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Marca/desmarca o coletor como piloto (recebe antes as versões publicadas para os pilotos). */
export async function setPilot(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const pilot = form.get("pilot") === "1";
  try {
    await api(`/v1/admin/devices/${id}`, { method: "PATCH", body: { pilot } });
    revalidatePath(`/devices/${id}`);
    revalidatePath("/apps");
    return { ok: pilot ? "Coletor marcado como piloto." : "Coletor fora dos pilotos: segue a versão de todos." };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function deleteDevice(form: FormData) {
  await api(`/v1/admin/devices/${String(form.get("id"))}`, { method: "DELETE" });
  revalidatePath("/");
  redirect("/");
}

// ---------------------------------------------------------------- cadastro

export type EnrollState = { error?: string; ok?: string; code?: string; maxUses?: number | null; id?: string } | undefined;

/** Cria um código de cadastro e devolve o código (a tela mostra o aviso e o código já entra na lista). */
export async function createEnrollment(_: EnrollState, form: FormData): Promise<EnrollState> {
  const maxUses = String(form.get("maxUses") ?? "").trim();
  const expires = String(form.get("expiresInDays") ?? "").trim();
  const configText = String(form.get("initialConfig") ?? "").trim();
  let initialConfig: unknown = null;
  if (configText) {
    try {
      initialConfig = JSON.parse(configText);
    } catch {
      return { error: "A configuração inicial não é um JSON válido." };
    }
    if (typeof initialConfig !== "object" || Array.isArray(initialConfig)) return { error: "A configuração inicial precisa ser um objeto JSON." };
  }
  let created: Enrollment;
  try {
    created = await api<Enrollment>("/v1/admin/enrollments", {
      method: "POST",
      body: {
        name: String(form.get("name") ?? ""),
        maxUses: maxUses ? Number(maxUses) : null,
        expiresInDays: expires ? Number(expires) : null,
        initialConfig,
        profileId: String(form.get("profileId") ?? "") || null,
        kind: form.get("kind") === "phone" ? "phone" : "collector",
      },
    });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/enroll");
  return { ok: "Código criado", code: created.code, maxUses: created.maxUses, id: created.id };
}

export async function revokeEnrollment(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  try {
    await api(`/v1/admin/enrollments/${id}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/enroll");
  return { ok: "Código revogado" };
}

export type QrState = { error?: string; svg?: string; payload?: string } | undefined;

/** Gera o QR de provisionamento. O Wi-Fi (opcional) entra só no QR, não fica gravado. */
export async function generateQr(_: QrState, form: FormData): Promise<QrState> {
  const ssid = String(form.get("ssid") ?? "").trim();
  const password = String(form.get("password") ?? "");
  try {
    const r = await api<{ payload: Record<string, unknown> }>(`/v1/admin/enrollments/${String(form.get("id"))}/qr`, {
      method: "POST",
      body: {
        wifi: ssid
          ? {
              ssid,
              password: password || undefined,
              hidden: form.get("hidden") === "on",
              security: (["WPA", "WEP", "NONE"] as const).find((x) => x === form.get("security")),
            }
          : null,
      },
    });
    const payload = JSON.stringify(r.payload);
    const svg = await QRCode.toString(payload, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
    return { svg, payload };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- perfis e configuração (fase 3)

function parseConfigField(form: FormData, field: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const raw = String(form.get(field) ?? "").trim();
  if (!raw) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, error: "JSON inválido." };
  }
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const config = parseConfigField(form, "config");
  if (!config.ok) return { error: config.error };
  const body = {
    name: String(form.get("name") ?? ""),
    description: String(form.get("description") ?? ""),
    config: config.value ?? {},
    // o formulário sempre manda a lista (marcador presente), mesmo vazia
    ...(form.has("managedAppsPresent") ? { managedApps: form.getAll("managedApp").map(String) } : {}),
  };
  let saved: { id: string };
  try {
    saved = id
      ? await api<{ id: string }>(`/v1/admin/profiles/${id}`, { method: "PUT", body })
      : await api<{ id: string }>("/v1/admin/profiles", { method: "POST", body });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/profiles");
  revalidatePath(`/profiles/${saved.id}`);
  if (!id) redirect(`/profiles/${saved.id}?salvo=1`);
  return { ok: "Perfil salvo. Os aparelhos com este perfil recebem a configuração no próximo contato (até 30 s)." };
}

/** Exclui o perfil; quem chama volta para a lista (os aparelhos dele ficam sem perfil, com a configuração que já têm). */
export async function deleteProfile(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/profiles/${String(form.get("id"))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/profiles");
  return { ok: "Perfil excluído" };
}

export async function setDeviceConfig(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const overrides = parseConfigField(form, "overrides");
  if (!overrides.ok) return { error: `Ajustes: ${overrides.error}` };
  const profileId = String(form.get("profileId") ?? "") || null;
  try {
    await api(`/v1/admin/devices/${id}/config`, { method: "PUT", body: { profileId, overrides: overrides.value } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(`/devices/${id}`);
  revalidatePath("/");
  return { ok: "Salvo. O aparelho recebe no próximo contato (até 30 s)." };
}

export async function reapplyConfig(form: FormData) {
  const id = String(form.get("id"));
  await api(`/v1/admin/devices/${id}/config/reapply`, { method: "POST" });
  revalidatePath(`/devices/${id}`);
  revalidatePath("/");
}

export async function bulkAssignProfile(_: FormState, form: FormData): Promise<FormState> {
  const deviceIds = form.getAll("deviceId").map(String);
  if (deviceIds.length === 0) return { error: "Selecione pelo menos um aparelho." };
  const profileId = String(form.get("profileId") ?? "");
  try {
    const r = await api<{ updated: number }>("/v1/admin/devices/bulk/profile", {
      method: "POST",
      body: { deviceIds, profileId: profileId === "__none__" ? null : profileId },
    });
    revalidatePath("/");
    return { ok: `${r.updated} aparelho(s) atualizado(s).` };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- comandos e apps (fase 4)

const COMMAND_LABEL: Record<CommandType, string> = {
  reboot: "Reiniciar",
  lock: "Bloquear tela",
  message: "Mensagem",
  screenshot: "Captura de tela",
  reload: "Recarregar kiosk",
  install_app: "Instalar app",
  uninstall_app: "Remover app",
};

/** Um comando para um ou vários aparelhos (campos deviceId repetidos). */
export async function sendCommand(_: FormState, form: FormData): Promise<FormState> {
  const deviceIds = form.getAll("deviceId").map(String);
  if (deviceIds.length === 0) return { error: "Selecione pelo menos um aparelho." };
  const type = String(form.get("type") ?? "") as CommandType;
  let payload: Record<string, unknown> = {};
  if (type === "message") {
    const text = String(form.get("text") ?? "").trim();
    if (!text) return { error: "Escreva a mensagem." };
    const title = String(form.get("title") ?? "").trim();
    payload = { text, ...(title ? { title } : {}) };
  } else if (type === "install_app") {
    const [packageName, versionCode] = String(form.get("app") ?? "").split("@");
    if (!packageName) return { error: "Escolha o app." };
    payload = { packageName, versionCode: versionCode ? Number(versionCode) : null };
  } else if (type === "uninstall_app") {
    const packageName = String(form.get("packageName") ?? "");
    if (!packageName) return { error: "Escolha o app." };
    payload = { packageName };
  } else if (!(type in COMMAND_LABEL)) {
    return { error: "Escolha o comando." };
  }
  try {
    const r = await api<{ created: number }>("/v1/admin/commands", { method: "POST", body: { deviceIds, type, payload } });
    for (const id of deviceIds) revalidatePath(`/devices/${id}`);
    return { ok: `${COMMAND_LABEL[type]}: enviado para ${r.created} aparelho(s). Chega no próximo contato (até 30 s).` };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function cancelCommand(form: FormData) {
  try {
    await api(`/v1/admin/commands/${String(form.get("id"))}/cancel`, { method: "POST" });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
  }
  revalidatePath(`/devices/${String(form.get("deviceId"))}`);
}

/** Token de uso único para o navegador mandar o APK direto para a API (a Vercel não aceita arquivos grandes). */
export async function uploadToken(): Promise<{ token: string; uploadUrl: string; kioskUploadUrl: string; maxApkMb: number } | { error: string }> {
  try {
    return await api<{ token: string; uploadUrl: string; kioskUploadUrl: string; maxApkMb: number }>("/v1/admin/apps/upload-token", { method: "POST" });
  } catch (e) {
    return { error: message(e) };
  }
}

export async function refreshApps() {
  revalidatePath("/apps");
}

export async function renameApp(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/apps/${encodeURIComponent(String(form.get("packageName")))}`, { method: "PATCH", body: { label: String(form.get("label") ?? "") } });
    revalidatePath("/apps");
    return { ok: "Nome salvo." };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function deleteApp(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/apps/${encodeURIComponent(String(form.get("packageName")))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/apps");
  return { ok: "Removido do repositório." };
}

export async function deleteAppVersion(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/apps/${encodeURIComponent(String(form.get("packageName")))}/versions/${Number(form.get("versionCode"))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/apps");
  return { ok: "Versão removida." };
}

// ---------------------------------------------------------------- app do kiosk

/**
 * Publica uma versão (app do kiosk ou leitor do SSW) para os pilotos ou para todos, agora ou na hora agendada
 * (`at`: "AAAA-MM-DDTHH:MM" no fuso do navegador, convertido no formulário para ISO com fuso).
 */
export async function publishRelease(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind"));
  const channel = String(form.get("channel"));
  const ref = String(form.get("ref"));
  const label = String(form.get("label") ?? ref);
  const at = String(form.get("at") ?? "").trim();
  const who = channel === "pilot" ? "os pilotos" : "todos os coletores";
  try {
    await api("/v1/admin/releases/publish", { method: "POST", body: { kind, channel, ref, ...(at ? { at } : {}) } });
    revalidatePath("/apps");
    if (at) {
      const when = new Date(at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: TZ });
      return { ok: `${label} agendada para ${who} em ${when}.` };
    }
    return { ok: `${label} publicada para ${who}. Os coletores recebem no próximo contato (e só depois de fechar uma carga aberta).` };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function cancelReleaseSchedule(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/releases/schedules/${String(form.get("id"))}`, { method: "DELETE" });
    revalidatePath("/apps");
    return { ok: "Agendamento cancelado." };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Encerra o teste: os pilotos voltam à versão de todos. */
export async function clearReleasePilot(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/releases/pilot/${String(form.get("kind"))}`, { method: "DELETE" });
    revalidatePath("/apps");
    return { ok: "Os pilotos voltaram à versão de todos." };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function discardKioskVersion(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/releases/kiosk/${String(form.get("code"))}`, { method: "DELETE" });
    revalidatePath("/apps");
    return { ok: "Versão descartada." };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- sessões, usuários e segurança (fase 1.1)

export async function revokeSession(form: FormData) {
  await api(`/v1/admin/sessions/${String(form.get("id"))}`, { method: "DELETE" });
  revalidatePath("/account");
  revalidatePath("/users");
}

export async function createUser(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "As senhas não conferem." };
  try {
    await api("/v1/admin/users", {
      method: "POST",
      body: {
        username: String(form.get("username") ?? ""),
        displayName: String(form.get("displayName") ?? ""),
        email: String(form.get("email") ?? ""),
        role: String(form.get("role") ?? "operator"),
        password,
      },
    });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/users");
  return { ok: "Usuário criado. Passe a senha inicial por um canal seguro." };
}

export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id"));
  const body: Record<string, unknown> = {};
  // nome: sempre enviado pelo formulário (vazio = volta a mostrar o nome de usuário)
  if (form.has("displayName")) body.displayName = String(form.get("displayName") ?? "");
  const email = String(form.get("email") ?? "").trim();
  if (email) body.email = email;
  const role = String(form.get("role") ?? "");
  if (role) body.role = role;
  const disabled = String(form.get("disabled") ?? "");
  if (disabled) body.disabled = disabled === "1";
  const password = String(form.get("password") ?? "");
  if (password) body.password = password;
  try {
    await api(`/v1/admin/users/${id}`, { method: "PATCH", body });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/users");
  return { ok: "Salvo." };
}

// ---------------------------------------------------------------- plataforma (fase 3.4)

/** Plano do formulário da empresa: limite (vazio = sem limite) e módulos marcados. */
function planFrom(form: FormData): { deviceLimit: number | null; modules: string[] } | { error: string } {
  const raw = String(form.get("deviceLimit") ?? "").trim();
  const deviceLimit = raw === "" ? null : Number(raw);
  if (deviceLimit !== null && (!Number.isInteger(deviceLimit) || deviceLimit < 0)) return { error: "Limite de coletores: um número inteiro (ou vazio, sem limite)." };
  return { deviceLimit, modules: form.getAll("modules").map(String) };
}

export async function createTenant(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "As senhas não conferem." };
  const plan = planFrom(form);
  if ("error" in plan) return plan;
  try {
    await api("/v1/platform/tenants", {
      method: "POST",
      body: {
        name: String(form.get("name") ?? ""),
        slug: String(form.get("slug") ?? ""),
        ...plan,
        admin: {
          username: String(form.get("username") ?? ""),
          displayName: String(form.get("displayName") ?? ""),
          email: String(form.get("email") ?? ""),
          password,
        },
      },
    });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/platform");
  // volta para a lista, que mostra o aviso da senha inicial (?criada=<nome>)
  redirect(`/platform?criada=${encodeURIComponent(String(form.get("name") ?? "").trim())}`);
}

export async function updateTenant(_: FormState, form: FormData): Promise<FormState> {
  const body: Record<string, unknown> = {};
  const name = String(form.get("name") ?? "").trim();
  if (name) body.name = name;
  const status = String(form.get("status") ?? "");
  if (status) body.status = status;
  if (form.get("plan")) {
    const plan = planFrom(form);
    if ("error" in plan) return plan;
    Object.assign(body, plan);
  }
  try {
    await api(`/v1/platform/tenants/${String(form.get("id"))}`, { method: "PATCH", body });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/platform");
  return { ok: status === "suspended" ? "Empresa suspensa." : status === "active" ? "Empresa reativada." : "Salvo." };
}

/** "Entrar como": esta sessão passa a ver a empresa (fica na auditoria das duas). */
export async function enterTenant(form: FormData) {
  const r = await api<{ tenant: { modules?: string[] } }>(`/v1/platform/tenants/${String(form.get("id"))}/enter`, { method: "POST" });
  revalidatePath("/", "layout");
  // sem a leitura do SSW no plano, não há Acompanhamento: abre em Aparelhos
  redirect(r.tenant.modules?.includes("ssw_reader") ? "/operations" : "/");
}

export async function exitTenant() {
  await api("/v1/platform/exit", { method: "POST" });
  revalidatePath("/", "layout");
  redirect("/platform");
}

/** O próprio nome de exibição (Conta). */
export async function updateMyName(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api("/v1/admin/me", { method: "PATCH", body: { displayName: String(form.get("displayName") ?? "") } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/", "layout");
  return { ok: "Nome salvo." };
}

export async function unlock(form: FormData) {
  await api("/v1/admin/security/unlock", { method: "POST", body: { kind: String(form.get("kind")), key: String(form.get("key")) } });
  revalidatePath("/users");
}

// ---------------------------------------------------------------- 2FA (fase 1.3a)

export type MfaState = { error?: string; ok?: string; attemptsLeft?: number; retryAfterSec?: number } | undefined;

/** Etapa 2: confere o código (e-mail ou recuperação). Deu certo: sessão normal, e o navegador fica confiável se pedido. */
export async function verifyMfa(_: MfaState, form: FormData): Promise<MfaState> {
  const jar = await cookies();
  const token = jar.get(MFA_COOKIE)?.value;
  if (!token) redirect("/login?etapa=expirou");
  const trustDevice = form.get("trust") === "on";
  const r = await apiMfa<{ token: string; expiresAt: string; trustToken: string | null; trustExpiresAt: string | null }>(token, "/v1/auth/mfa/verify", {
    method: String(form.get("method") ?? "email"),
    code: String(form.get("code") ?? ""),
    trustDevice,
  });
  if (r.status === 401) {
    jar.delete(MFA_COOKIE);
    jar.delete(MFA_INFO_COOKIE);
    redirect(`/login?etapa=${r.json.error === "too_many_attempts" ? "tentativas" : "expirou"}`);
  }
  if (r.status !== 200) return { error: r.json.message ?? "Código incorreto.", attemptsLeft: r.json.attemptsLeft, retryAfterSec: r.json.retryAfterSec };
  // rotação: a sessão anterior do navegador (se houver) sai no servidor
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await apiRevokeToken(previous);
  jar.set(SESSION_COOKIE, r.json.token, { ...cookieBase, expires: new Date(r.json.expiresAt) });
  if (r.json.trustToken && r.json.trustExpiresAt) jar.set(TRUST_COOKIE, r.json.trustToken, { ...cookieBase, expires: new Date(r.json.trustExpiresAt) });
  jar.delete(MFA_COOKIE);
  jar.delete(MFA_INFO_COOKIE);
  redirect("/");
}

export async function resendMfaCode(_: MfaState): Promise<MfaState> {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) redirect("/login?etapa=expirou");
  const r = await apiMfa<{ emailHint: string }>(token, "/v1/auth/mfa/email/send");
  if (r.status === 401) redirect("/login?etapa=expirou");
  if (r.status === 429) return { error: r.json.message, retryAfterSec: r.json.retryAfterSec };
  if (r.status !== 200) return { error: r.json.message ?? "Não foi possível enviar." };
  return { ok: `Código novo enviado para ${r.json.emailHint}.`, retryAfterSec: 60 };
}

export async function cancelMfa() {
  const jar = await cookies();
  jar.delete(MFA_COOKIE);
  jar.delete(MFA_INFO_COOKIE);
  redirect("/login");
}

export type RecoveryState = { codes?: string[]; error?: string } | undefined;

export async function generateRecoveryCodes(_: RecoveryState): Promise<RecoveryState> {
  try {
    const r = await api<{ codes: string[] }>("/v1/admin/mfa/recovery-codes", { method: "POST" });
    revalidatePath("/account");
    return { codes: r.codes };
  } catch (e) {
    return { error: message(e) };
  }
}

export async function revokeTrustedDevice(form: FormData) {
  await api(`/v1/admin/mfa/trusted-devices/${String(form.get("id"))}`, { method: "DELETE" });
  revalidatePath("/account");
}

export async function resetUserMfa(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/users/${String(form.get("id"))}/reset-mfa`, { method: "POST" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/users");
  return { ok: "2FA zerado: códigos de recuperação e navegadores confiáveis apagados; sessões encerradas." };
}

// ---------------------------------------------------------------- app autenticador (fase 1.3b)

export type TotpSetupState = { secret?: string; svg?: string; error?: string } | undefined;

/** Passo 1: senha atual → chave nova e QR Code (o SVG é gerado aqui, a partir do otpauth:// da API). */
export async function setupTotp(_: TotpSetupState, form: FormData): Promise<TotpSetupState> {
  try {
    const r = await api<{ secret: string; uri: string }>("/v1/admin/mfa/totp/setup", {
      method: "POST",
      body: { password: String(form.get("password") ?? "") },
    });
    const svg = await QRCode.toString(r.uri, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
    return { secret: r.secret, svg };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Passo 2: o primeiro código do app confirma a ativação. */
export async function confirmTotp(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api("/v1/admin/mfa/totp/confirm", { method: "POST", body: { code: String(form.get("code") ?? "") } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "App autenticador ativado. No próximo login o código será pedido pelo app." };
}

export async function disableTotp(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api("/v1/admin/mfa/totp/disable", { method: "POST", body: { password: String(form.get("password") ?? "") } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "App autenticador desativado. O código volta a ser enviado por e-mail." };
}

// ---------------------------------------------------------------- passkeys (fase 1.3c)
// Chamadas a partir do navegador (componentes cliente): o navegador faz a cerimônia WebAuthn no meio.

type PasskeyOptions = { challengeId: string; options: Record<string, unknown> };
export type PasskeyStep = { ok?: boolean; error?: string; challengeId?: string; options?: Record<string, unknown> };

/** Sessão normal no cookie (rotação: a anterior do navegador sai) e fim da etapa 2, se houver. */
async function startSession(r: { token: string; expiresAt: string; trustToken?: string | null; trustExpiresAt?: string | null }) {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await apiRevokeToken(previous);
  jar.set(SESSION_COOKIE, r.token, { ...cookieBase, expires: new Date(r.expiresAt) });
  if (r.trustToken && r.trustExpiresAt) jar.set(TRUST_COOKIE, r.trustToken, { ...cookieBase, expires: new Date(r.trustExpiresAt) });
  jar.delete(MFA_COOKIE);
  jar.delete(MFA_INFO_COOKIE);
}

/** "Entrar com passkey" (sem usuário e senha): 1. desafio. */
export async function passkeyLoginOptions(): Promise<PasskeyStep> {
  const r = await apiAnon<PasskeyOptions>("/v1/auth/passkey/options");
  if (r.status !== 200) return { error: r.json.message ?? "Não foi possível começar." };
  return { challengeId: r.json.challengeId, options: r.json.options };
}

/** 2. resposta do navegador → sessão. */
export async function passkeyLoginFinish(challengeId: string, response: unknown): Promise<PasskeyStep> {
  const r = await apiAnon<{ token: string; expiresAt: string }>("/v1/auth/passkey/verify", { challengeId, response });
  if (r.status !== 200) return { error: r.json.message ?? "Não foi possível entrar com esta passkey." };
  await startSession(r.json);
  return { ok: true };
}

/** Etapa 2 do login (depois da senha) com passkey. */
export async function mfaPasskeyOptions(): Promise<PasskeyStep> {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) return { error: "A confirmação expirou. Entre de novo." };
  const r = await apiMfa<PasskeyOptions>(token, "/v1/auth/mfa/passkey/options");
  if (r.status !== 200) return { error: r.json.message ?? "Não foi possível começar." };
  return { challengeId: r.json.challengeId, options: r.json.options };
}

export async function mfaPasskeyFinish(challengeId: string, response: unknown, trustDevice: boolean): Promise<PasskeyStep> {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) return { error: "A confirmação expirou. Entre de novo." };
  const r = await apiMfa<{ token: string; expiresAt: string; trustToken: string | null; trustExpiresAt: string | null }>(token, "/v1/auth/mfa/passkey/verify", {
    challengeId,
    response,
    trustDevice,
  });
  if (r.status !== 200) return { error: r.json.message ?? "Passkey não confirmada." };
  await startSession(r.json);
  return { ok: true };
}

/** Conta → Adicionar passkey: 1. senha atual → desafio. */
export async function registerPasskeyOptions(password: string): Promise<PasskeyStep> {
  try {
    const r = await api<PasskeyOptions>("/v1/admin/passkeys/register/options", { method: "POST", body: { password } });
    return { challengeId: r.challengeId, options: r.options };
  } catch (e) {
    return { error: message(e) };
  }
}

/** 2. resposta do navegador → passkey cadastrada. */
export async function registerPasskeyFinish(challengeId: string, response: unknown, name: string): Promise<PasskeyStep> {
  try {
    await api("/v1/admin/passkeys/register/verify", { method: "POST", body: { challengeId, response, name } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: true };
}

export async function removePasskey(form: FormData) {
  await api(`/v1/admin/passkeys/${String(form.get("id"))}`, { method: "DELETE" });
  revalidatePath("/account");
}

// ---------------------------------------------------------------- acompanhamento de operações (fase 2.3)

/** Ingresso de uso único (60 s) para a tela abrir a conexão ao vivo direto na API. */
export async function opsStreamTicket(): Promise<{ ticket?: string; url?: string; error?: string }> {
  try {
    const r = await api<{ ticket: string; url: string }>("/v1/admin/ops/stream-ticket", { method: "POST" });
    return { ticket: r.ticket, url: r.url };
  } catch (e) {
    return { error: message(e) };
  }
}

/** Como terminou uma carga (para o aviso em tempo real): motivo e volumes lidos/total. */
export async function opsOperationEnd(deviceId: string, opId: string): Promise<{ endReason: string | null; endDetail: string | null; read: number; total: number } | null> {
  try {
    const d = await api<OpsDetail>(`/v1/admin/ops/devices/${encodeURIComponent(deviceId)}?op=${encodeURIComponent(opId)}`);
    const o = d.operation;
    return o && o.id === opId ? { endReason: o.endReason, endDetail: o.endDetail ?? null, read: o.read.qty, total: o.total.qty } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- direitos dos titulares (LGPD, Fase 1, parte 5)

/** Anonimiza um colaborador (usuário do SSW): some de cargas, estado atual e eventos; os números ficam. */
export async function anonymizeSubject(_: FormState, form: FormData): Promise<FormState> {
  const user = String(form.get("user") ?? "").trim();
  if (!user) return { error: "Informe o usuário do SSW." };
  // confirmação digitada: o usuário do SSW tem de ser repetido exatamente (não dá para desfazer)
  if (String(form.get("confirm") ?? "").trim() !== user) return { error: "Digite o usuário do SSW exatamente como aparece para confirmar." };
  try {
    const r = await api<{ operations: number }>(`/v1/admin/privacy/subjects/${encodeURIComponent(user)}/anonymize`, { method: "POST" });
    revalidatePath("/titulares");
    revalidatePath("/cargas");
    return { ok: `Colaborador anonimizado. ${r.operations} carga(s) ficaram sem identificação.` };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- notificações no celular (Web Push)

export type PushEventKey = "start" | "done" | "stopped" | "scan_error";
type PushResult = { ok?: string; error?: string };

/** Inscreve este navegador (o objeto vem de PushSubscription.toJSON() no aparelho). */
export async function pushSubscribe(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): Promise<PushResult> {
  try {
    await api("/v1/admin/push/subscribe", { method: "POST", body: { endpoint: sub.endpoint, keys: sub.keys } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Notificações ligadas neste aparelho." };
}

export async function pushUnsubscribe(endpoint: string): Promise<PushResult> {
  try {
    await api("/v1/admin/push/unsubscribe", { method: "POST", body: { endpoint } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Notificações desligadas neste aparelho." };
}

/** Eventos escolhidos em "Avisar quando" (para os avisos dentro do painel seguirem a mesma escolha). */
export async function pushEventsGet(): Promise<PushEventKey[] | null> {
  try {
    return (await api<{ events: PushEventKey[] }>("/v1/admin/push")).events;
  } catch {
    return null;
  }
}

export async function pushSetEvents(events: PushEventKey[]): Promise<PushResult> {
  try {
    await api("/v1/admin/push/events", { method: "PUT", body: { events } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Preferências salvas." };
}

export async function pushTest(): Promise<PushResult> {
  try {
    const r = await api<{ sent: number; total: number }>("/v1/admin/push/test", { method: "POST" });
    if (!r.total) return { error: "Nenhum aparelho com notificação ligada." };
    if (!r.sent) return { error: "O serviço de push recusou o envio. Desligue e ligue de novo neste aparelho." };
    return { ok: `Teste enviado para ${r.sent} ${r.sent === 1 ? "aparelho" : "aparelhos"}.` };
  } catch (e) {
    return { error: message(e) };
  }
}

// ---------------------------------------------------------------- Relatórios: turnos da operação

/** Salva os turnos (só administradores; a API confere). */
export async function saveShifts(shifts: { name: string; start: number }[]): Promise<{ ok?: string; error?: string }> {
  try {
    await api("/v1/admin/ops/shifts", { method: "PUT", body: { shifts } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/reports");
  return { ok: "Turnos salvos." };
}

// ---------------------------------------------------------------- Minha conta (Sentinel): resultados para os avisos

/** Encerra uma sessão (minha, ou de qualquer usuário da empresa, se administrador). */
export async function endMySession(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/sessions/${String(form.get("id"))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  revalidatePath("/users");
  return { ok: "Sessão encerrada" };
}

/** Encerra todas as minhas sessões menos esta (uma a uma, pela mesma rota de encerrar). */
export async function endOtherSessions(_: FormState): Promise<FormState> {
  try {
    const { sessions } = await api<{ sessions: { id: string; current: boolean }[] }>("/v1/admin/sessions");
    for (const s of sessions.filter((x) => !x.current)) await api(`/v1/admin/sessions/${s.id}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Outras sessões encerradas" };
}

/** Tira um navegador da lista de confiáveis (ele volta a pedir o segundo passo). */
export async function forgetBrowser(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/mfa/trusted-devices/${String(form.get("id"))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Navegador removido" };
}

/** Remove uma passkey minha. */
export async function deletePasskey(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api(`/v1/admin/passkeys/${String(form.get("id"))}`, { method: "DELETE" });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/account");
  return { ok: "Passkey removida" };
}

/** Desbloqueia uma conta ou um IP antes do tempo (Usuários > Bloqueios ativos). */
export async function unlockKey(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api("/v1/admin/security/unlock", { method: "POST", body: { kind: String(form.get("kind")), key: String(form.get("key")) } });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/users");
  return { ok: "Desbloqueado" };
}
