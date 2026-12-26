"use client";

import { useEffect, useState } from "react";
import { Button, Segmented, Switch, Table, Td, Th, useToast } from "@/ds";
import { A11Y_DEFAULTS, applyA11y, readA11y, saveA11y, type A11yPrefs } from "@/lib/a11yPrefs";
import type { SessionInfo } from "@/lib/api";
import { useHydrated } from "@/lib/client";
import { ago } from "@/lib/format";
import { browserName, Row, SectionHead } from "./Row";
import s from "./account.module.css";

const same = (a: A11yPrefs, b: A11yPrefs) => (Object.keys(a) as (keyof A11yPrefs)[]).every((k) => a[k] === b[k]);

/**
 * Acessibilidade: densidade das tabelas, tamanho do texto e ajustes de leitura. Valem para este navegador. As escolhas
 * já aparecem na tela enquanto se mexe (prévia); só ficam com "Salvar preferências". Sair sem salvar desfaz.
 */
export function Accessibility({ sessions }: { sessions: SessionInfo[] }) {
  // as preferências moram no navegador: sem elas o servidor não sabe o que marcar
  if (!useHydrated()) return <SectionHead title="Acessibilidade" />;
  return <Prefs sessions={sessions} />;
}

function Prefs({ sessions }: { sessions: SessionInfo[] }) {
  const toast = useToast();
  const [saved, setSaved] = useState(readA11y);
  const [draft, setDraft] = useState(saved);
  const [now] = useState(() => Date.now());
  const set = <K extends keyof A11yPrefs>(k: K, v: A11yPrefs[K]) => setDraft((d) => ({ ...d, [k]: v }));

  // prévia ao vivo; ao sair da seção sem salvar, volta ao que estava guardado
  useEffect(() => applyA11y(draft), [draft]);
  useEffect(() => () => applyA11y(readA11y()), []);

  const save = () => {
    saveA11y(draft);
    setSaved(draft);
    toast.show({ tone: "success", title: "Preferências salvas", message: "As opções de acessibilidade foram aplicadas." });
  };

  return (
    <>
      <SectionHead title="Acessibilidade" hint="Ajustes de leitura e de toque. Valem para este navegador." />
      <div className={s.rows}>
        <Row label="Densidade das tabelas" hint="Altura das linhas nas listas do painel" wide>
          <Segmented
            label="Densidade das tabelas"
            value={draft.density}
            onChange={(v) => set("density", v as A11yPrefs["density"])}
            options={[
              { value: "compact", label: "Compacta" },
              { value: "default", label: "Padrão" },
              { value: "comfortable", label: "Detalhada" },
            ]}
          />
        </Row>
        {sessions.length > 0 && (
          <div className={s.preview}>
            <span className={s.previewLabel}>Prévia, com as suas sessões</span>
            <Table caption="Prévia da densidade das tabelas" frameClassName={s.previewFrame}>
              <thead>
                <tr>
                  <Th>Navegador</Th>
                  <Th>IP</Th>
                  <Th>Última atividade</Th>
                </tr>
              </thead>
              <tbody>
                {sessions.slice(0, 3).map((x) => (
                  <tr key={x.id}>
                    <Td strong>{browserName(x.userAgent)}</Td>
                    <Td mono>{x.ip ?? "—"}</Td>
                    <Td muted suppressHydrationWarning>
                      {ago(x.lastUsedAt, now)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        <Row label="Tamanho do texto" hint="Amplia o conteúdo das telas; o menu fica igual" wide>
          <Segmented
            label="Tamanho do texto"
            value={draft.text}
            onChange={(v) => set("text", v as A11yPrefs["text"])}
            options={[
              { value: "default", label: "Padrão" },
              { value: "large", label: "Grande" },
              { value: "xlarge", label: "Muito grande" },
            ]}
          />
        </Row>
      </div>
      <div className={s.switches}>
        <Switch end label="Alto contraste" hint="Bordas e textos secundários mais fortes" checked={draft.contrast} onChange={(e) => set("contrast", e.target.checked)} />
        <Switch
          end
          label="Reduzir animações"
          hint="Tira os movimentos da interface (o ajuste do sistema também vale)"
          checked={draft.motion}
          onChange={(e) => set("motion", e.target.checked)}
        />
        <Switch
          end
          label="Rótulos de texto nos status"
          hint="Escreve “Online”, “Offline” e “desatualizado” ao lado dos ícones"
          checked={draft.statusText}
          onChange={(e) => set("statusText", e.target.checked)}
        />
        <Switch end label="Foco do teclado reforçado" hint="Contorno mais grosso no item em foco" checked={draft.focus} onChange={(e) => set("focus", e.target.checked)} />
        <Switch
          end
          label="Avisos para leitores de tela"
          hint="Lê em voz alta os avisos que aparecem no canto da tela"
          checked={draft.announce}
          onChange={(e) => set("announce", e.target.checked)}
        />
        <Switch end label="Alvos de toque ampliados" hint="Botões e campos mais altos, para telas de toque" checked={draft.touch} onChange={(e) => set("touch", e.target.checked)} />
      </div>
      <div className={s.formFoot}>
        <Button variant="secondary" onClick={() => setDraft(A11Y_DEFAULTS)} disabled={same(draft, A11Y_DEFAULTS)}>
          Restaurar padrões
        </Button>
        <Button icon="check" onClick={save} disabled={same(draft, saved)}>
          Salvar preferências
        </Button>
      </div>
    </>
  );
}
