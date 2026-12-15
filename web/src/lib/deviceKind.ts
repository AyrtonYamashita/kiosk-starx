/** Coletor de carga x celular de funcionário (sem importar lib/api, que é só do servidor). */
import type { DeviceKind } from "./api";

export const DEVICE_KIND_LABEL: Record<DeviceKind, string> = { collector: "Coletor", phone: "Celular" };
/** parâmetro ?tipo= da tela de Aparelhos */
export const KIND_PARAM: Record<DeviceKind, string> = { collector: "coletores", phone: "celulares" };
export const kindFromParam = (v: string | undefined): DeviceKind => (v === "celulares" ? "phone" : "collector");
