import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { api, type Me } from "@/lib/api";
import { SubjectRows, type Subject } from "./SubjectRows";
import { PageHeader } from "@/components/PageHeader";
import { Copy, Eraser, ListChecks, Search } from "lucide-react";

export const dynamic = "force-dynamic";

/**
 * Direitos dos titulares (LGPD, Art. 18). Os colaboradores não acessam o painel, então o administrador atende por eles,
 * a partir do canal de privacidade da empresa: confirma o que existe, exporta (cópia/portabilidade) e anonimiza.
 */
export default async function TitularesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await api<Me>("/v1/admin/me");
  if (me.role !== "admin") notFound();
  const { q = "" } = await searchParams;
  const { subjects } = await api<{ subjects: Subject[] }>(`/v1/admin/privacy/subjects?q=${encodeURIComponent(q)}`);

  return (
    <div className="stack wide fit-page">
      <PageHeader title="Privacidade" aside={<span>Direitos dos colaboradores sobre os próprios dados (LGPD, art. 18)</span>} />

      <div className="privacy-rights">
        <div className="card privacy-right">
          <span className="quick-ico" aria-hidden>
            <ListChecks size={20} strokeWidth={1.75} />
          </span>
          <span>
            <strong>Confirmar o que existe</strong>
            <span className="muted small">A tabela mostra cargas e bipagens de cada colaborador no sistema.</span>
          </span>
        </div>
        <div className="card privacy-right">
          <span className="quick-ico" aria-hidden>
            <Copy size={20} strokeWidth={1.75} />
          </span>
          <span>
            <strong>Entregar uma cópia</strong>
            <span className="muted small">Exportar baixa tudo o que consta sobre a pessoa.</span>
          </span>
        </div>
        <div className="card privacy-right">
          <span className="quick-ico" aria-hidden>
            <Eraser size={20} strokeWidth={1.75} />
          </span>
          <span>
            <strong>Anonimizar</strong>
            <span className="muted small">Tira o usuário do SSW e mantém os números. Resposta completa em até 15 dias; tudo fica na auditoria.</span>
          </span>
        </div>
      </div>

      <div className="section-head">
        <div className="section-head-col">
          <h2>Colaboradores</h2>
          <span className="muted small">Todos que bipam no SSW e têm registro no Starx.</span>
        </div>
        <form method="get" role="search" className="collab-filters">
          <label className="dev-search collab-search">
            <Search size={16} strokeWidth={1.75} aria-hidden />
            <input name="q" type="search" defaultValue={q} placeholder="Buscar por usuário do SSW" aria-label="Buscar por usuário do SSW" maxLength={64} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </label>
          {q && (
            <Link href="/titulares" className="link-button">
              limpar
            </Link>
          )}
        </form>
      </div>

      {/* a tabela fica sempre na tela: o estado da anonimização mora nela (o aviso não se perde quando a lista esvazia) */}
      <div className="card list-card">
        <div className="list-scroll">
          <table>
            <thead>
              <tr>
                <th>Colaborador</th>
                <th style={{ textAlign: "right" }}>Cargas</th>
                <th style={{ textAlign: "right" }}>Bipagens</th>
                <th>Primeira bipagem</th>
                <th>Última bipagem</th>
                <th style={{ textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              <SubjectRows subjects={subjects} empty={q ? "Nenhum colaborador com esse usuário." : "Nenhum colaborador identificado nas cargas."} />
            </tbody>
          </table>
        </div>
        <div className="list-foot">
          <span className="muted small">
            {subjects.length} {subjects.length === 1 ? "colaborador" : "colaboradores"}
            {subjects.length === 50 ? " (os 50 mais recentes; refine a busca)" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
