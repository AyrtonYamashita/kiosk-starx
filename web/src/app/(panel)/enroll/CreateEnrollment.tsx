"use client";

import { useActionState, useMemo, useState } from "react";
import { Braces, ChevronDown, CircleCheck, CircleX, Minus, Plus } from "lucide-react";
import { createEnrollment } from "@/lib/actions";
import { TZ } from "@/lib/format";

const EXAMPLE = `{
  "kiosk": { "enabled": true, "mode": "apps", "apps": ["com.android.chrome"] },
  "security": { "pin": "1234" }
}`;

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

/**
 * Novo código de cadastro (canvas "Cadastro"): nome, limite de aparelhos (− / +; vazio = sem limite), perfil e
 * validade por data (vira "expira em N dias" para a API), e a configuração avançada em JSON validada na hora.
 */
export function CreateEnrollment({ profiles }: { profiles: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createEnrollment, undefined);
  const [limit, setLimit] = useState<number | null>(null);
  const [until, setUntil] = useState(() => ymd(new Date(Date.now() + 30 * 86_400_000)));
  const [json, setJson] = useState("");
  const [advanced, setAdvanced] = useState(true);
  const days = useMemo(() => {
    if (!until) return "";
    const diff = Math.ceil((new Date(`${until}T23:59:59`).getTime() - new Date(`${ymd(new Date())}T00:00:00`).getTime()) / 86_400_000);
    return String(Math.max(1, diff));
  }, [until]);
  const jsonState = useMemo(() => {
    if (!json.trim()) return null;
    try {
      const v = JSON.parse(json);
      return typeof v === "object" && v && !Array.isArray(v) ? { ok: true, text: "JSON válido" } : { ok: false, text: "Precisa ser um objeto JSON ({ … })" };
    } catch (e) {
      return { ok: false, text: `JSON inválido: ${(e as Error).message}` };
    }
  }, [json]);

  return (
    <form action={action} className="stack enroll-form">
      <div className="enroll-fields">
        <label>
          Nome
          <input name="name" required maxLength={80} placeholder="Ex.: Filial Cuiabá · Expedição" />
        </label>
        <label>
          Limite de aparelhos
          <span className="stepper">
            <button type="button" aria-label="Diminuir limite" onClick={() => setLimit((v) => (v === null || v <= 1 ? null : v - 1))}>
              <Minus size={16} strokeWidth={2} aria-hidden />
            </button>
            <input
              name="maxUses"
              inputMode="numeric"
              value={limit ?? ""}
              placeholder="sem limite"
              onChange={(e) => {
                const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                setLimit(Number.isFinite(n) && n > 0 ? n : null);
              }}
              aria-label="Limite de aparelhos (vazio = sem limite)"
            />
            <button type="button" aria-label="Aumentar limite" onClick={() => setLimit((v) => (v ?? 0) + 1)}>
              <Plus size={16} strokeWidth={2} aria-hidden />
            </button>
          </span>
        </label>
        <label>
          Perfil
          <select name="profileId" defaultValue="">
            <option value="">Nenhum (configurar depois)</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Validade
          <input type="date" value={until} min={ymd(new Date())} onChange={(e) => setUntil(e.target.value)} aria-label="Validade (vazio = sem validade)" />
          <input type="hidden" name="expiresInDays" value={days} />
        </label>
        {/* tipo: último no HTML para não mexer nas larguras por posição dos outros campos; o CSS o põe depois do nome */}
        <label className="enroll-kind-field">
          Tipo
          <select name="kind" defaultValue="collector" title="Coletor lê o SSW e aparece no Acompanhamento; celular é só gestão do aparelho">
            <option value="collector">Coletor</option>
            <option value="phone">Celular</option>
          </select>
        </label>
      </div>

      <button type="button" className="enroll-advanced" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
        <ChevronDown size={16} strokeWidth={2} aria-hidden />
        <Braces size={16} strokeWidth={1.75} aria-hidden /> Configuração avançada
      </button>
      {advanced && (
        <div className="stack" style={{ gap: 6 }}>
          <textarea
            name="initialConfig"
            title="Mesmo JSON da tela do aparelho; complementa o perfil e vai no QR. security.pin pode ir em texto: o aparelho grava só o hash."
            className="mono" placeholder={EXAMPLE} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} rows={8} />
          {jsonState && (
            <span className={`state ${jsonState.ok ? "good" : "bad"}`}>
              {jsonState.ok ? <CircleCheck size={16} strokeWidth={2} aria-hidden /> : <CircleX size={16} strokeWidth={2} aria-hidden />} {jsonState.text}
            </span>
          )}
        </div>
      )}
      {!advanced && json && <input type="hidden" name="initialConfig" value={json} />}

      {state?.error && <div className="alert error">{state.error}</div>}
      <div className="enroll-foot">
        <span className="muted small">O código é gerado ao criar e já aparece na lista abaixo.</span>
        <button className="primary" disabled={pending || (jsonState !== null && !jsonState.ok)}>
          <Plus size={18} strokeWidth={2} aria-hidden /> {pending ? "Criando…" : "Criar código"}
        </button>
      </div>
    </form>
  );
}
