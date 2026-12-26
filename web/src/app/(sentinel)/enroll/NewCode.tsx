"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { Button, Card, DatePicker, Field, Icon, Input, Segmented, Select, useToast } from "@/ds";
import { createEnrollment, type EnrollState } from "@/lib/actions";
import { TZ } from "@/lib/format";
import type { ProfileOption } from "./EnrollView";
import { JsonField, checkJson } from "@/features/config/JsonField";
import s from "./enroll.module.css";

const EXAMPLE = `{
  "kiosk": { "enabled": true, "mode": "apps", "apps": ["com.android.chrome"] },
  "security": { "pin": "1234" }
}`;

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const in30 = () => ymd(new Date(Date.now() + 30 * 86_400_000));

/**
 * Novo código (Proto-Cadastro): nome, limite de aparelhos (− e +; vazio = sem limite), perfil, validade por data
 * (vai como "expira em N dias") e tipo de aparelho; a configuração avançada é um JSON que vale só para este código.
 * Criar mostra o aviso com o código e limpa o formulário; o código já entra na lista.
 */
export function NewCode({ profiles, onCreated }: { profiles: ProfileOption[]; onCreated?: () => void }) {
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [limit, setLimit] = useState<number | null>(10);
  const [until, setUntil] = useState(in30);
  const [json, setJson] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [kind, setKind] = useState<"collector" | "phone">("collector");
  const jsonState = checkJson(json);
  const days = useMemo(() => {
    if (!until) return "";
    // dias de hoje até a data escolhida (o servidor soma a partir de agora: vence nesse dia, na hora de hoje)
    const diff = Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${ymd(new Date())}T00:00:00Z`)) / 86_400_000);
    return String(Math.max(1, diff));
  }, [until]);

  const [, action, pending] = useActionState(async (prev: EnrollState, fd: FormData): Promise<EnrollState> => {
    const r = await createEnrollment(prev, fd);
    if (r?.error) {
      toast.show({ tone: "danger", title: "Não foi possível criar o código", message: r.error });
      return r;
    }
    if (r?.code) {
      toast.show({
        tone: "success",
        title: "Código criado",
        message: r.maxUses ? `${r.code} já pode ser usado em até ${r.maxUses} ${r.maxUses === 1 ? "aparelho" : "aparelhos"}.` : `${r.code} já pode ser usado, sem limite de aparelhos.`,
      });
      form.current?.reset();
      setLimit(10);
      setUntil(in30());
      setJson("");
      setAdvanced(false);
      onCreated?.();
    }
    return r;
  }, undefined);

  return (
    <Card title="Novo código" className={s.newCard}>
      <form
        ref={form}
        action={action}
        className={s.newForm}
        onSubmit={(e) => {
          if (jsonState && !jsonState.ok) {
            e.preventDefault();
            setAdvanced(true);
            toast.show({ tone: "danger", title: "Corrija o JSON", message: "A configuração avançada tem erros." });
          }
        }}
      >
        <div className={s.fields}>
          <Field label="Nome">
            <Input name="name" required maxLength={80} placeholder="Ex.: Coletores doca 3" autoComplete="off" />
          </Field>
          <Field label="Limite de aparelhos" hint="Máximo que podem usar o código">
            <div className={s.stepper}>
              <Button
                variant="secondary"
                iconOnly
                icon="menos"
                label="Diminuir o limite"
                disabled={limit === null}
                onClick={() => setLimit((v) => (v === null || v <= 1 ? null : v - 1))}
              />
              <Input
                name="maxUses"
                inputMode="numeric"
                mono
                className={s.stepperInput}
                value={limit ?? ""}
                placeholder="Sem limite"
                onChange={(e) => {
                  const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                  setLimit(Number.isFinite(n) && n > 0 ? Math.min(n, 100_000) : null);
                }}
              />
              <Button variant="secondary" iconOnly icon="mais" label="Aumentar o limite" onClick={() => setLimit((v) => Math.min((v ?? 0) + 1, 100_000))} />
            </div>
          </Field>
          <Field label="Perfil">
            <Select name="profileId" defaultValue="">
              <option value="">Nenhum (configurar depois)</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Validade" hint={until ? undefined : "O código não vence"}>
            <DatePicker value={until} onChange={setUntil} min={ymd(new Date())} clearLabel="Sem validade" placeholder="Sem validade" />
          </Field>
          <input type="hidden" name="expiresInDays" value={days} />
        </div>

        <div className={s.advancedRow}>
          <button type="button" className={s.advancedToggle} aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
            Configuração avançada
            <Icon name="seta-baixo" size={16} className={s.chevron} />
          </button>
          <span className={s.muted}>JSON que complementa o perfil, só para este código</span>
        </div>
        {advanced ? (
          <JsonField name="initialConfig" value={json} onChange={setJson} placeholder={EXAMPLE} label="Configuração avançada em JSON" emptyText="Vazio: vale só o perfil" />
        ) : (
          json && <input type="hidden" name="initialConfig" value={json} />
        )}

        <div className={s.newFoot}>
          <div className={s.kindPick}>
            <span className={s.kindLabel}>
              Tipo de aparelho
            </span>
            <Segmented
              label="Tipo de aparelho"
              name="kind"
              size="sm"
              value={kind}
              onChange={setKind}
              options={[
                { value: "collector", label: "Coletor" },
                { value: "phone", label: "Celular" },
              ]}
            />
          </div>
          <Button type="submit" loading={pending} className={s.createBtn}>
            Criar código
          </Button>
        </div>
      </form>
    </Card>
  );
}
