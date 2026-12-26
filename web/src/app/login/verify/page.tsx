import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MFA_COOKIE, MFA_INFO_COOKIE } from "@/lib/api";
import { VerifyForm, type Method } from "./VerifyForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirme o acesso · Sentinel MDM" };

type Info = { methods: Method[]; emailHint: string | null; codeSent: boolean; retryAfterSec: number; trustDays: number; at: number; who?: string };

const serverNow = () => Date.now();

/** Segundos que ainda faltam para poder pedir outro código (a espera começou em `at`). */
function waitSec(info: Info, now: number) {
  return Math.max(0, Math.ceil((info.retryAfterSec || (info.codeSent ? 60 : 0)) - (now - info.at) / 1000));
}

/** Etapa 2 do login (Proto-Login): escolher como confirmar e digitar o código, ou usar a passkey. */
export default async function VerifyPage() {
  const jar = await cookies();
  if (!jar.get(MFA_COOKIE)) redirect("/login");
  let info: Info;
  try {
    info = JSON.parse(jar.get(MFA_INFO_COOKIE)?.value ?? "");
  } catch {
    redirect("/login");
  }
  return (
    <VerifyForm
      methods={info.methods}
      emailHint={info.emailHint}
      codeSent={info.codeSent}
      trustDays={info.trustDays}
      initialWaitSec={waitSec(info, serverNow())}
      who={info.who ?? null}
    />
  );
}
