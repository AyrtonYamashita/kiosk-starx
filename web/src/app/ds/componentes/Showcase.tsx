"use client";

import { useState } from "react";
import {
  Avatar, Badge, BottomSheet, Button, Card, Checkbox, ChoiceGroup, Chip, Chips, ClearFilters, ConfirmDialog, DetailRow, DetailSection,
  Drawer, EmptyState, ErrorState, Field, Input, KpiCard, Menu, MenuItem, MenuLabel, MenuRadioGroup, MenuSeparator, Modal, OfflineBanner,
  Popover, ProgressBar, Radio, SearchInput, Segmented, Select, SeverityBars, SheetItem, Slider, StatusIndicator, Switch, Tab, TabList,
  TabPanel, Table, TableSkeleton, Tabs, Td, Textarea, Th, Tooltip, TooltipProvider, Tr, ToastProvider, useToast, type SortDir,
} from "@/ds";
import s from "../catalog.module.css";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h2 className={s.h2}>{title}</h2>
      <div className={s.card}>{children}</div>
    </>
  );
}

function Row({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div>
      {label && <h3 className={s.h3}>{label}</h3>}
      <div className={s.row} style={{ alignItems: "center", gap: "var(--space-3)" }}>{children}</div>
    </div>
  );
}

function ToastButtons() {
  const toast = useToast();
  return (
    <Row label="Notificações (5 s, 8 s, crítico fica; até 3; passe o mouse para pausar)">
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "success", title: "Carga concluída", message: "Placa de exemplo, 312 volumes bipados." })}>Sucesso</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "info", title: "Nova versão do app", message: "Liberada em piloto.", action: { label: "Ver", onClick: () => {} } })}>Informação</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "warning", title: "Coletor parado", message: "Sem bipar há 6 min." })}>Alerta</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "danger", title: "Erro de bipagem", message: "Volume já bipado nesta carga." })}>Crítico</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "warning", title: "Coletor parado", message: "Sem bipar há 6 min.", actions: [{ label: "Abrir aparelho", onClick: () => {} }, { label: "Dispensar", onClick: () => {} }] })}>Alerta com ação</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show({ tone: "danger", title: "Erro grave de bipagem", message: "Volume lido na carga errada.", actions: [{ label: "Ver erro", onClick: () => {} }, { label: "Silenciar", onClick: () => {} }] })}>Crítico com ação</Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          const id = toast.show({ tone: "info", title: "Enviando perfil", message: "Aplicando nos aparelhos.", loading: true });
          setTimeout(() => toast.update(id, { tone: "success", title: "Perfil aplicado", message: "Todos os aparelhos receberam.", loading: false }), 2500);
        }}
      >
        Em andamento
      </Button>
    </Row>
  );
}

export function Showcase({ theme }: { theme: "light" | "dark" }) {
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: "nome", dir: "asc" });
  const [sel, setSel] = useState<string[]>(["COL-0240"]);
  const [doca, setDoca] = useState("3");
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const rows = [
    { nome: "Rita Alves", col: "COL-0219", st: "info" as const, stText: "Em andamento", n: 98 },
    { nome: "Pedro Lima", col: "COL-0151", st: "warning" as const, stText: "Divergência", n: 86 },
    { nome: "Marcos Silva", col: "COL-0240", st: "success" as const, stText: "Concluída", n: 142 },
  ];
  const toggleSort = (key: string) => setSort((o) => ({ key, dir: o.key === key && o.dir === "asc" ? "desc" : "asc" }));
  const dir = (key: string) => (sort.key === key ? sort.dir : null);

  return (
    <ToastProvider>
      <TooltipProvider>
        <section data-theme={theme} className={s.side} aria-label={theme === "light" ? "Modo claro" : "Modo escuro"}>
          <span className={s.eyebrow}>{theme === "light" ? "Modo claro" : "Modo escuro"}</span>

          <Section title="Botões">
            <Row label="Variantes">
              <Button>Salvar</Button>
              <Button variant="secondary">Cancelar</Button>
              <Button variant="tertiary">Ver detalhes</Button>
              <Button variant="danger">Revogar</Button>
            </Row>
            <Row label="Carregando e desabilitado">
              <Button loading={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 2000); }}>Salvar</Button>
              <Button variant="secondary" loading>Salvar</Button>
              <Button disabled>Salvar</Button>
              <Button variant="secondary" disabled>Salvar</Button>
              <Button variant="tertiary" disabled>Salvar</Button>
              <Button variant="danger" disabled>Revogar</Button>
            </Row>
            <Row label="Tamanhos e ícones">
              <Button size="sm">Pequeno</Button>
              <Button>Médio</Button>
              <Button size="lg">Grande</Button>
              <Button variant="secondary" icon="baixar">Com ícone</Button>
              <Button variant="secondary" iconOnly icon="editar" label="Editar" />
              <Button variant="tertiary" iconEnd="seta-direita">Abrir</Button>
            </Row>
          </Section>

          <Section title="Campos">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "14px 16px" }}>
              <Field label="Nome do código"><Input placeholder="Ex.: Equipe da manhã" /></Field>
              <Field label="Nome do código" hint="Aparece na tela do aparelho"><Input defaultValue="Equipe da manhã" /></Field>
              <Field label="Código do volume" error="Use 14 dígitos"><Input mono defaultValue="3304512" /></Field>
              <Field label="Código do volume" success="Volume encontrado"><Input mono defaultValue="33045120001234" /></Field>
              <Field label="Buscar carga" hint="Consultando"><Input icon="buscar" loading defaultValue="CTRC 884213" /></Field>
              <Field label="Nome do código"><Input disabled defaultValue="Equipe da manhã" /></Field>
              <Field label="Perfil"><Select defaultValue="kiosk"><option value="kiosk">Kiosk padrão</option><option value="site">Só o site</option></Select></Field>
              <Field label="Pesquisa"><SearchInput placeholder="Placa, volume ou CTRC" kbd="/" /></Field>
              <Field label="E-mail" required error="Informe um e-mail completo, como nome@empresa.com.br"><Input type="email" defaultValue="ana.ribeiro@" /></Field>
              <Field label="Mensagem para o aparelho"><Textarea placeholder="Até 200 caracteres" /></Field>
            </div>
            <Row label="Só no login: campo com a linha de baixo">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, width: "100%" }}>
                <Field label="Usuário ou e-mail"><Input appearance="underline" icon="email" placeholder="voce@empresa.com.br" /></Field>
                <Field label="Senha" error="Senha incorreta. Restam 2 tentativas antes do bloqueio temporário."><Input appearance="underline" icon="cadeado" type="password" defaultValue="senha-exemplo" /></Field>
              </div>
            </Row>
          </Section>

          <Section title="Controles">
            <Row label="Segmentado">
              <Segmented label="Modo" options={[{ value: "grade", label: "Grade de apps" }, { value: "site", label: "Site" }]} />
              <Segmented label="Conexão" options={[{ value: "todos", label: "Todos" }, { value: "on", label: "Online" }, { value: "off", label: "Offline" }]} />
              <Segmented label="Desabilitado" disabled options={[{ value: "a", label: "Padrão" }, { value: "b", label: "Outro" }]} />
            </Row>
            <Row label="Caixa, radio e chave">
              <Checkbox label="Bateria baixa" defaultChecked />
              <Checkbox label="Kiosk ativo" />
              <Checkbox label="Parte" indeterminate />
              <Checkbox label="Com erro" invalid />
              <Checkbox label="Desabilitado" disabled defaultChecked />
            </Row>
            <Row>
              <ChoiceGroup legend="Mostrar" row>
                <Radio name={`r-${theme}`} label="Todos" defaultChecked />
                <Radio name={`r-${theme}`} label="Só online" />
                <Radio name={`r-${theme}`} label="Desabilitado" disabled />
              </ChoiceGroup>
            </Row>
            <Row>
              <Switch label="Retorno por inatividade" defaultChecked />
              <Switch label="Aviso sonoro" />
              <Switch label="Desabilitado" disabled defaultChecked />
            </Row>
            <div style={{ maxWidth: 360, paddingTop: 24 }}>
              <Slider label="Retorno por inatividade" defaultValue={60} min={0} max={300} step={5} format={(v) => (v === 0 ? "Nunca" : `${v} s`)} />
            </div>
          </Section>

          <Section title="Abas e chips de filtro">
            <Tabs defaultValue="geral">
              <TabList flush>
                <Tab value="geral">Geral</Tab>
                <Tab value="comandos">Comandos</Tab>
                <Tab value="config">Configuração</Tab>
                <Tab value="apps" count="12">Apps</Tab>
              </TabList>
              <TabPanel value="geral"><p className="t-body t-muted" style={{ paddingTop: 12 }}>Conteúdo da aba Geral.</p></TabPanel>
              <TabPanel value="comandos"><p className="t-body t-muted" style={{ paddingTop: 12 }}>Conteúdo da aba Comandos.</p></TabPanel>
              <TabPanel value="config"><p className="t-body t-muted" style={{ paddingTop: 12 }}>Conteúdo da aba Configuração.</p></TabPanel>
              <TabPanel value="apps"><p className="t-body t-muted" style={{ paddingTop: 12 }}>Conteúdo da aba Apps.</p></TabPanel>
            </Tabs>
            <Chips>
              <Chip active icon="calendario" menu>Hoje</Chip>
              <Chip menu>Doca 3</Chip>
              <Chip icon="calendario">22/12 a 22/12</Chip>
              <Chip active onRemove={() => {}}>Online</Chip>
              <ClearFilters />
            </Chips>
          </Section>

          <Section title="Status, gravidade e progresso">
            <Row>
              <Badge tone="success">Concluída</Badge>
              <Badge tone="info">Em andamento</Badge>
              <Badge tone="warning">Divergência</Badge>
              <Badge tone="danger">Interrompida</Badge>
              <Badge tone="primary">Selecionada</Badge>
              <Badge tone="neutral">Rascunho</Badge>
            </Row>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <StatusIndicator status="online" detail="Falou há 12 s" />
              <StatusIndicator status="offline" detail="Sem sinal há 2 h" />
              <StatusIndicator status="idle" detail="Sem bipar há 6 min" />
              <StatusIndicator status="error" detail="Código KSK-503" />
            </div>
            <Row label="Gravidade">
              <SeverityBars level={1} /> <SeverityBars level={2} /> <SeverityBars level={3} /> <SeverityBars level={4} />
            </Row>
            <ProgressBar label="Carga de exemplo" value={72} />
            <ProgressBar label="Instalação do app" value={100} tone="success" valueText="Concluída" />
            <ProgressBar label="Bateria" value={38} tone="warning" />
            <ProgressBar label="Bateria" value={12} tone="danger" />
          </Section>

          <Section title="Tabela e estados">
            <Table caption="Colaboradores de exemplo">
              <thead>
                <tr>
                  <Th shrink><span className="sr-only">Selecionar</span></Th>
                  <Th sort={dir("nome")} onSort={() => toggleSort("nome")}>Colaborador</Th>
                  <Th>Coletor</Th>
                  <Th>Situação</Th>
                  <Th num sort={dir("n")} onSort={() => toggleSort("n")}>Cargas</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const on = sel.includes(r.col);
                  return (
                    <Tr key={r.col} interactive selected={on}>
                      <Td shrink>
                        <Checkbox label={<span className="sr-only">Selecionar {r.nome}</span>} checked={on} onChange={() => setSel((l) => (on ? l.filter((x) => x !== r.col) : [...l, r.col]))} />
                      </Td>
                      <Td strong>{r.nome}</Td>
                      <Td mono>{r.col}</Td>
                      <Td><Badge tone={r.st}>{r.stText}</Badge></Td>
                      <Td num>{r.n}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <TableSkeleton rows={2} columns={4} />
            <EmptyState title="Nenhuma carga encontrada" action={<Button variant="secondary" size="sm">Limpar filtros</Button>}>
              Confira o código ou limpe os filtros.
            </EmptyState>
            <ErrorState title="Não foi possível carregar as cargas." code="LOAD-503" action={<Button variant="secondary" size="sm">Tentar de novo</Button>}>
              Verifique a conexão e tente de novo.
            </ErrorState>
            <OfflineBanner action={<Button variant="secondary">Tentar agora</Button>}>Mostrando os dados de 15:21. Eles podem estar desatualizados.</OfflineBanner>
          </Section>

          <Section title="Cards e indicadores">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
              <KpiCard label="Cargas" value="1.284" foot={<Badge tone="success">8,2% a mais</Badge>} />
              <KpiCard label="Erros" value="18,4%" foot={<Badge tone="danger">2,1 p.p.</Badge>} onClick={() => {}} />
              <KpiCard label="Em rota" value="37" foot={<Badge tone="info">Agora</Badge>} selected onClick={() => {}} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Card padding="md">
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Avatar name="Marcos Silva" />
                  <div>
                    <div style={{ font: "600 14px/20px var(--family-sans)" }}>Marcos Silva</div>
                    <div className="t-caption t-muted">Operador · Doca 3</div>
                  </div>
                </div>
              </Card>
              <Card padding="md">
                <DetailSection title="Aparelho">
                  <DetailRow label="Modelo">Zebra TC21</DetailRow>
                  <DetailRow label="Série" mono>SN 8F2A91</DetailRow>
                </DetailSection>
                <DetailSection title="Estado">
                  <DetailRow label="Conexão"><StatusIndicator status="online" compact /></DetailRow>
                </DetailSection>
              </Card>
            </div>
          </Section>

          <Section title="Menus, modais e painéis">
            <Row>
              <Menu trigger={<Button variant="secondary" iconEnd="seta-baixo">Ações</Button>} label="Ações do perfil">
                <MenuItem icon="editar">Editar</MenuItem>
                <MenuItem icon="copiar">Duplicar</MenuItem>
                <MenuItem icon="baixar">Baixar JSON</MenuItem>
                <MenuItem icon="arquivo" disabled>Arquivar</MenuItem>
                <MenuSeparator />
                <MenuItem icon="lixeira" danger>Excluir perfil</MenuItem>
              </Menu>
              <Menu trigger={<Button variant="secondary" iconEnd="seta-baixo">Doca {doca}</Button>} align="start">
                <MenuLabel>Unidade</MenuLabel>
                <MenuRadioGroup value={doca} onValueChange={setDoca} options={["1", "2", "3", "4"].map((v) => ({ value: v, label: `Doca ${v}` }))} />
              </Menu>
              <Popover trigger={<Button variant="tertiary" icon="info">Tempo de tela</Button>} title="Tempo de tela">
                Com 0 s a tela nunca escurece. Use só em docas com energia fixa.
              </Popover>
              <Tooltip content="Copiar código">
                <Button variant="secondary" iconOnly icon="copiar" label="Copiar código" />
              </Tooltip>
            </Row>
            <Row>
              <ConfirmDialog
                trigger={<Button variant="danger">Revogar código</Button>}
                title="Revogar o código de exemplo?"
                description="O aparelho perde o acesso na próxima sincronização. Essa ação não pode ser desfeita."
                confirmLabel="Revogar"
                check="Entendo que o aparelho vai parar"
                onConfirm={() => new Promise((r) => setTimeout(r, 1200))}
              />
              <Modal trigger={<Button variant="secondary">Modal</Button>} title="Enviar aviso" description="A mensagem aparece na tela do aparelho." footer={<><Button variant="secondary">Cancelar</Button><Button>Enviar</Button></>}>
                <Field label="Mensagem"><Textarea /></Field>
              </Modal>
              <Drawer
                trigger={<Button variant="secondary">Painel lateral</Button>}
                title="Editar usuário"
                footer={<><Button variant="secondary">Cancelar</Button><Button>Salvar</Button></>}
              >
                <Field label="Nome"><Input defaultValue="Marcos Silva" /></Field>
                <Field label="Papel"><Select defaultValue="op"><option value="op">Operador</option><option value="ad">Administrador</option></Select></Field>
                <Switch label="Conta ativa" defaultChecked />
              </Drawer>
              <Button variant="secondary" onClick={() => setSheet(true)}>Folha inferior</Button>
              <BottomSheet open={sheet} onOpenChange={setSheet} title="Carga de exemplo">
                <SheetItem icon="bipagens">Ver bipagens</SheetItem>
                <SheetItem icon="copiar">Copiar código</SheetItem>
                <SheetItem icon="erros" danger>Reportar erro</SheetItem>
              </BottomSheet>
            </Row>
            <ToastButtons />
          </Section>
        </section>
      </TooltipProvider>
    </ToastProvider>
  );
}
