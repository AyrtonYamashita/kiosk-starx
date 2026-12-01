"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { anonymizeSubject } from "@/lib/actions";
import { dateTime } from "@/lib/format";
import { useActionToast } from "@/components/Toasts";
import { Download, Eraser } from "lucide-react";
import { TriangleAlert } from "@/components/animate-ui/icons/triangle-alert";
import { closeSheet } from "@/lib/sheet";

export type Subject = { user: string; operations: number; firstAt: string; lastAt: string; scans: number };

const fmt = (n: number) => n.toLocaleString("pt-BR");

/**
 * Linhas da tela Privacidade. O estado da anonimização fica aqui (não em cada linha): a linha do colaborador
 * anonimizado some da lista na mesma atualização, e o aviso de resultado se perderia junto com ela.
 * Anonimizar abre a confirmação do canvas (caixa no desktop, folha de baixo no celular): o que acontece, o aviso de
 * que não dá para desfazer, "Exportar cópia antes" e o usuário do SSW digitado para liberar o botão (a action confere
 * de novo no servidor).
 */
export function SubjectRows({ subjects, empty }: { subjects: Subject[]; empty: string }) {
  const [state, action, pending] = useActionState(anonymizeSubject, undefined);
  useActionToast(state);
  const [target, setTarget] = useState<Subject | null>(null);
  const [typed, setTyped] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (target && !d.open) {
      d.showModal();
      input.current?.focus();
    }
  }, [target]);
  // depois de enviar: fecha (o resultado aparece como aviso)
  useEffect(() => {
    if (state && dialog.current?.open) closeSheet(dialog.current);
  }, [state]);

  const close = () => closeSheet(dialog.current);
  const ok = !!target && typed.trim() === target.user;

  return (
    <>
      {state?.error && (
        <tr>
          <td colSpan={6}>
            <span className="alert error small">{state.error}</span>
          </td>
        </tr>
      )}
      {subjects.length === 0 && (
        <tr>
          <td colSpan={6} className="muted">
            {empty}
          </td>
        </tr>
      )}
      {subjects.map((s) => (
        <tr key={s.user}>
          <td>
            <span className="collab-who">
              <span className="avatar" aria-hidden>
                {s.user.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?"}
              </span>
              <span>{s.user}</span>
            </span>
          </td>
          <td className="mono" style={{ textAlign: "right" }}>
            {s.operations}
          </td>
          <td className="mono" style={{ textAlign: "right" }}>
            {s.scans}
          </td>
          <td className="mono small">{dateTime(s.firstAt).replace(",", "")}</td>
          <td className="mono small">{dateTime(s.lastAt).replace(",", "")}</td>
          <td>
            <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
              <a href={`/titulares/export/${encodeURIComponent(s.user)}`} className="button" download>
                <Download size={18} strokeWidth={1.75} aria-hidden /> Exportar
              </a>
              <button
                type="button"
                className="danger-outline"
                disabled={pending}
                onClick={() => {
                  setTyped("");
                  setTarget(s);
                }}
              >
                <Eraser size={18} strokeWidth={1.75} aria-hidden /> Anonimizar
              </button>
            </div>
          </td>
        </tr>
      ))}
      <tr className="sr-only-row" aria-hidden={!target}>
        <td colSpan={6}>
          <dialog
            ref={dialog}
            className="confirm-dialog anon-dialog"
            aria-labelledby="anon-title"
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
            onClose={() => setTarget(null)}
            onClick={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            {target && (
              <form action={action} className="confirm-box anon-box">
                <input type="hidden" name="user" value={target.user} />
                <div className="confirm-head">
                  <span className="confirm-icon danger" aria-hidden>
                    <Eraser size={20} strokeWidth={1.75} />
                  </span>
                  <div className="confirm-texts">
                    <h2 id="anon-title">Anonimizar {target.user}?</h2>
                    <p>
                      O usuário do SSW é trocado por um código. As {fmt(target.operations)} cargas e as {fmt(target.scans)} bipagens continuam nos relatórios, sem
                      identificar a pessoa.
                    </p>
                  </div>
                </div>
                <div className="anon-warn">
                  <TriangleAlert size={18} strokeWidth={1.75} />
                  <span>Não dá para desfazer. Se a pessoa pediu uma cópia, exporte antes.</span>
                </div>
                <label className="cfg-field">
                  Digite o usuário do SSW para confirmar
                  <input
                    ref={input}
                    name="confirm"
                    className="mono"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder={target.user}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </label>
                <div className="anon-actions">
                  <a href={`/titulares/export/${encodeURIComponent(target.user)}`} className="button" download>
                    <Download size={18} strokeWidth={1.75} aria-hidden /> Exportar cópia antes
                  </a>
                  <span className="spacer" />
                  <button type="button" onClick={close}>
                    Cancelar
                  </button>
                  <button className="danger-solid" disabled={!ok || pending}>
                    <Eraser size={18} strokeWidth={1.75} aria-hidden /> {pending ? "Anonimizando…" : "Anonimizar"}
                  </button>
                </div>
              </form>
            )}
          </dialog>
        </td>
      </tr>
    </>
  );
}
