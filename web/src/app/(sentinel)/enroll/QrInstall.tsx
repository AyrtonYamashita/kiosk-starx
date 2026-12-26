"use client";

import { useActionState, useRef, useState } from "react";
import { Button, Card, EmptyState, Field, Icon, Input, Select, Switch, useToast } from "@/ds";
import type { Enrollment, Release } from "@/lib/api";
import { generateQr, type QrState } from "@/lib/actions";
import s from "./enroll.module.css";

const HOW = [
  "Reinicie o aparelho de fábrica e toque 6 vezes na tela de boas-vindas.",
  "Conecte-se ao Wi-Fi (se não estiver no QR) e aponte a câmera para este QR Code.",
  "Aguarde: o app é baixado, instalado e o aparelho é cadastrado.",
  "Em Android 14 ou superior, desative o Play Protect no aparelho antes, se ele pedir.",
];

/** Nome de arquivo a partir do nome do código ("Doca Cuiabá" → "qr-doca-cuiaba"). */
function fileName(e: Enrollment) {
  const slug = e.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `qr-${slug || e.code.toLowerCase()}`;
}

/** SVG do QR → PNG grande (para imprimir ou mandar por mensagem). */
async function svgToPng(svg: string, size = 1024): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error("imagem"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, size, size);
    return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("png"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Cadastro via QR Code (Proto-Cadastro): o QR de provisionamento do Android para o código escolhido, com o Wi-Fi
 * opcional (a senha entra só no QR, não fica gravada). Baixar a imagem em PNG ou imprimir.
 */
export function QrInstall({
  codes,
  chosen,
  onChoose,
  release,
}: {
  codes: Enrollment[];
  chosen: Enrollment | null;
  onChoose: (id: string) => void;
  release: Release | null;
}) {
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [security, setSecurity] = useState("WPA");
  const [qr, action, pending] = useActionState(async (prev: QrState, fd: FormData): Promise<QrState> => {
    const r = await generateQr(prev, fd);
    if (r?.error) toast.show({ tone: "danger", title: "Não foi possível gerar o QR Code", message: r.error });
    return { ...r, code: String(fd.get("id")) } as QrState & { code: string };
  }, undefined);
  // o QR mostrado é do código escolhido; trocar de código pede outro
  const shown = qr && "code" in qr && qr.code === chosen?.id && qr.svg ? qr : null;

  if (!release || codes.length === 0 || !chosen) {
    return (
      <Card>
        <EmptyState icon="qrcode" title={!release ? "Nenhum APK publicado no servidor" : "Nenhum código ativo"} center>
          {!release ? "Publique o app do kiosk para cadastrar por QR Code." : "Crie um código na aba Código: o aparelho é cadastrado com ele."}
        </EmptyState>
      </Card>
    );
  }

  const download = async () => {
    if (!shown?.svg) return;
    try {
      const png = await svgToPng(shown.svg);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(png);
      a.download = `${fileName(chosen)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      toast.show({ tone: "danger", title: "Não foi possível baixar a imagem" });
    }
  };
  const print = () => {
    if (!shown?.svg) return;
    const w = window.open("", "_blank", "width=640,height=760");
    if (!w) {
      toast.show({ tone: "warning", title: "O navegador bloqueou a janela", message: "Libere as janelas deste site para imprimir, ou baixe a imagem." });
      return;
    }
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    w.document.write(
      `<!doctype html><title>${esc(chosen.name)}</title><style>body{font:14px system-ui;text-align:center;padding:24px}svg{width:360px;height:360px}</style>` +
        `<h2>${esc(chosen.name)}</h2>${shown.svg}<p>Código ${esc(chosen.code)} · reinicie de fábrica, toque 6 vezes na tela de boas-vindas e leia o QR.</p>` +
        `<script>onload=()=>{print();}</script>`,
    );
    w.document.close();
  };

  return (
    <div className={s.methodGrid}>
      <Card title="Cadastro via QR Code" className={s.methodCard}>
        <form ref={form} action={action} className={s.methodFields}>
          <input type="hidden" name="id" value={chosen.id} />
          <Field label="Código" hint={`${chosen.profileName ? `Perfil ${chosen.profileName}` : "Sem perfil"} · ${chosen.kind === "phone" ? "celular" : "coletor"}`}>
            <Select value={chosen.id} onChange={(e) => onChoose(e.target.value)}>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.code}
                </option>
              ))}
            </Select>
          </Field>
          <div className={s.pair}>
            <Field label="Nome da rede (SSID)" hint="Opcional: sem ele, conecte o Wi-Fi no aparelho">
              <Input name="ssid" maxLength={64} autoComplete="off" placeholder="Ex.: Depósito-CD" />
            </Field>
            <Field label="Senha da rede">
              <Input name="password" type="password" maxLength={128} autoComplete="new-password" placeholder="Senha do Wi-Fi" disabled={security === "NONE"} />
            </Field>
          </div>
          <Field label="Segurança">
            <Select name="security" value={security} onChange={(e) => setSecurity(e.target.value)}>
              <option value="WPA">WPA2/WPA3 pessoal</option>
              <option value="WEP">WEP</option>
              <option value="NONE">Aberta (sem senha)</option>
            </Select>
          </Field>
          <Switch name="hidden" label="Rede oculta" hint="Ative se o nome da rede não aparece na lista do aparelho" />
          <p className={`${s.hint} ${s.hintRow}`}>
            <Icon name="cadeado" size={14} /> A senha do Wi-Fi entra só no QR Code; não fica gravada no servidor.
          </p>
          <Button type="submit" icon="qrcode" loading={pending} className={s.startBtn}>
            {shown ? "Atualizar QR Code" : "Gerar QR Code"}
          </Button>
        </form>
      </Card>

      <Card title={shown ? chosen.name : "QR Code"} className={s.methodCard}>
        {shown?.svg ? (
          <div className={s.qrWrap}>
            <div className={s.qr} role="img" aria-label={`QR Code de cadastro do código ${chosen.code}`} dangerouslySetInnerHTML={{ __html: shown.svg }} />
            <p className={s.muted}>Vale enquanto o código {chosen.code} estiver ativo. Gere de novo se mudar o Wi-Fi ou o app.</p>
            <div className={s.qrActions}>
              <Button variant="secondary" icon="baixar" onClick={download}>
                Baixar imagem
              </Button>
              <Button variant="secondary" icon="arquivo" onClick={print}>
                Imprimir
              </Button>
            </div>
            {shown.payload && (
              <details className={s.before}>
                <summary>Conteúdo do QR Code</summary>
                <pre className={s.cmdText}>{JSON.stringify(JSON.parse(shown.payload), null, 2)}</pre>
              </details>
            )}
          </div>
        ) : (
          <EmptyState icon="qrcode" title="Preencha os dados do Wi-Fi e gere o QR Code" center>
            O aparelho lê o QR na configuração inicial, logo depois do reset de fábrica.
          </EmptyState>
        )}
        <h3 className={s.drawerTitle}>Como usar</h3>
        <ol className={s.how}>
          {HOW.map((t, i) => (
            <li key={i}>
              <span className={s.stepN} aria-hidden>
                {i + 1}
              </span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
