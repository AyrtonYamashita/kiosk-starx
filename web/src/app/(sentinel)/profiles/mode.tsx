import { Badge } from "@/ds";
import type { Json } from "@/lib/api";
import { kioskModeLabel } from "@/lib/format";

/** Modo do kiosk de uma configuração, como etiqueta (Proto-Perfis: Site em azul, os outros neutros). */
export function ModeBadge({ config }: { config: Record<string, Json> | null | undefined }) {
  const k = (config?.kiosk ?? {}) as { enabled?: boolean; mode?: string };
  if (k.enabled === false)
    return (
      <Badge tone="warning" icon={false}>
        Kiosk desligado
      </Badge>
    );
  const mode = k.mode ?? "apps";
  return (
    <Badge tone={mode === "web" ? "info" : "neutral"} icon={false}>
      {kioskModeLabel[mode] ?? "Grade de apps"}
    </Badge>
  );
}
