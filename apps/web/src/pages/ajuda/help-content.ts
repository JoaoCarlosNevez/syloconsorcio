// Conteúdo do manual de uso (aba Ajuda). Só dados — a tela fica em
// AjudaPage.tsx e a poda por papel em help-filter.ts.
//
// Regra de ouro: tudo aqui foi conferido no código (menu do AppLayout,
// guards das rotas da API, permissões por papel em
// apps/api/src/auth/permissions.ts). Nunca descreva algo que o papel não
// consegue fazer — marque o trecho com `audience`. Telas que ainda são de
// mentira (Plano e Cobrança, 2FA, Sessões ativas, idioma/fuso, página
// /app/metas) ficam de fora de propósito.
//
// Realce: **texto** vira negrito (nomes de botões, abas e campos).

import type { HelpAudience, HelpSection } from './help-types'

// ── Públicos reutilizados ────────────────────────────────────────────────────

/** Quem trabalha com leads (todo mundo de uma Representação; o Master não). */
const LEADS: HelpAudience = { all: ['lead.read'] }
const EDIT_LEADS: HelpAudience = { all: ['lead.update'] }
const ASSIGN: HelpAudience = { all: ['lead.assign'] }
const NO_ASSIGN: HelpAudience = { all: ['lead.read'], none: ['lead.assign'] }
const TASKS: HelpAudience = { all: ['task.read'] }
const SELLER: HelpAudience = { roles: ['SELLER'] }
/** Quem opera o funil ADM (o Vendedor só acompanha — regra por papel no código). */
const ADM_OPERATORS: HelpAudience = {
  all: ['lead.update'],
  roles: ['ADMIN', 'MANAGER', 'BACKOFFICE'],
}
const MANAGE_COMMISSIONS: HelpAudience = { all: ['commission.manage'] }
/** Rede — qualquer membro de um Master ou de uma Diretoria (network.read):
 * acompanha os painéis e gerencia as comissões da rede. */
const NETWORK: HelpAudience = { all: ['network.read'] }
/** ADM do Master/Diretoria e Dono da Diretoria (network.backoffice): os funis da rede. */
const NETWORK_ADM: HelpAudience = { all: ['network.backoffice'] }
/** Dono do Master ou da Diretoria: a equipe própria (user.remove na rede). */
const NETWORK_OWNER: HelpAudience = { all: ['network.read', 'user.remove'] }
/** Organizações de rede: Master e Diretoria (INCORPORADORA no banco). */
const NETWORK_ORGS = ['MASTER', 'INCORPORADORA'] as const
/** Quem vende numa Representação: Vendedor, Supervisor e Dono. */
const SELLS: HelpAudience = { roles: ['SELLER', 'MANAGER', 'ADMIN'], none: ['network.read'] }
/** Comissões: todo mundo menos o Administrativo (regra de showsCommissionsTab). */
const COMMISSIONS: HelpAudience = { anyOf: [SELLS, NETWORK] }
const OWNER_SETTINGS: HelpAudience = { all: ['organization.update'] }
/** Todos menos o Administrativo, que fica no ADM e no Pós-venda (role-access.ts +
 * lead-scope.ts): sem Comercial, Ranking e Comissões. */
const NOT_BACKOFFICE: HelpAudience = { roles: ['SELLER', 'MANAGER', 'ADMIN'] }
/** Comercial: quem trabalha com leads, menos o Administrativo. */
const SALES_FUNNELS: HelpAudience = { all: ['lead.read'], roles: ['SELLER', 'MANAGER', 'ADMIN'] }
/** Pós-venda: quem trabalha com leads, o Administrativo incluído. */
const POST_SALE_FUNNEL: HelpAudience = {
  all: ['lead.read'],
  roles: ['SELLER', 'MANAGER', 'ADMIN', 'BACKOFFICE'],
}
const BACKOFFICE: HelpAudience = { roles: ['BACKOFFICE'] }

export const HELP_MANUAL: readonly HelpSection[] = [
  // ── Primeiros passos ───────────────────────────────────────────────────────
  {
    id: 'primeiros-passos',
    title: 'Primeiros passos',
    summary: 'Como entrar, se localizar no menu e entender o que o seu papel permite.',
    icon: 'start',
    topics: [
      {
        id: 'entrar',
        title: 'Entrar no SyloCRM',
        keywords: ['login', 'acesso', 'senha', 'esqueci'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra o SyloCRM no navegador e informe o seu **e-mail** e a sua **senha**.' },
              {
                text: 'No primeiro acesso, use a senha temporária que o seu gestor passou e depois troque por uma sua em **Configurações → Segurança**.',
              },
              { text: 'Pronto: você cai na tela de **Início**.' },
            ],
          },
          {
            kind: 'tip',
            text: 'Esqueceu a senha? Fale com o gestor da sua representação — ele consegue te ajudar.',
          },
        ],
      },
      {
        id: 'menu',
        title: 'O menu lateral',
        keywords: ['navegação', 'sidebar', 'sair', 'organização', 'trocar'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Do lado esquerdo fica o menu com as áreas do sistema. Você só vê as áreas que o seu papel usa — por isso o menu de um colega pode ser diferente do seu.',
          },
          {
            kind: 'list',
            items: [
              { text: '**Início** — o resumo do seu dia ou da sua equipe.' },
              {
                text: '**Comercial**, **ADM** e **Pós-venda** — os funis de clientes.',
                audience: SALES_FUNNELS,
              },
              {
                text: '**ADM** e **Pós-venda** — o funil das cotas vendidas, onde você confere e efetiva cada uma, e o acompanhamento do cliente depois.',
                audience: BACKOFFICE,
              },
              {
                text: '**Comercial**, **ADM** e **Pós-venda** da rede — os funis de todas as Representações juntos, num lugar só.',
                audience: NETWORK_ADM,
              },
              {
                text: '**Tarefas** e **Chat** — o que fazer e a conversa com a equipe.',
                audience: TASKS,
              },
              {
                text: '**Minhas comissões** — a previsão do que você tem a receber.',
                audience: SELLS,
              },
              { text: '**Comissões** — as comissões da rede.', audience: NETWORK },
              {
                text: '**Ranking** — o pódio de vendas e a corrida de ligações e visitas.',
                audience: { roles: ['SELLER', 'MANAGER', 'ADMIN'], none: ['network.read'] },
              },
              { text: '**Configurações** — a sua conta e, para gestores, a organização.' },
              { text: '**Ajuda** — este manual.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'No pé do menu ficam o botão **Sair**, o sininho de notificações e o seu cartão — clique nele para abrir o seu **Perfil**.',
          },
          {
            kind: 'paragraph',
            audience: NETWORK,
            text: 'No Master e na Diretoria não há patente: o seu cartão mostra o seu papel na rede (ex.: **ADM do Master**).',
          },
          {
            kind: 'paragraph',
            audience: LEADS,
            text: 'O **ADM** e o **Pós-venda** podem ter outro nome na sua organização, e somem do menu quando o Dono desliga o funil.',
          },
          {
            kind: 'tip',
            text: 'Se você participa de mais de uma organização, clique no nome da organização no topo do menu para trocar de uma para outra.',
          },
        ],
      },
      {
        id: 'termos',
        title: 'Termos de Uso e Política de Privacidade',
        keywords: ['termos', 'privacidade', 'lgpd', 'política', 'dados'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Os **Termos de Uso** e a **Política de Privacidade** do SyloCRM ficam abertos para qualquer pessoa, sem precisar entrar: no endereço do SyloCRM com **/termos** e **/privacidade** no final (ex.: app.sylocrm.com.br/termos).',
          },
          {
            kind: 'list',
            title: 'Onde achar os links:',
            items: [
              { text: 'No pé da tela de login.' },
              { text: 'No fim da página de **Configurações**.' },
              { text: 'No celular, na aba **Perfil**, embaixo de **Sair**.' },
              {
                text: 'Na proposta que o cliente recebe: o pé da página leva à **Política de Privacidade**.',
              },
            ],
          },
        ],
      },
      {
        id: 'seu-papel',
        title: 'O que o seu papel permite',
        keywords: [
          'permissão',
          'papel',
          'função',
          'vendedor',
          'supervisor',
          'dono',
          'administrativo',
        ],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Cada pessoa tem um papel na organização, definido pelo Dono em **Configurações → Equipe**. Este manual mostra só o que o seu papel consegue fazer.',
          },
          {
            kind: 'list',
            title: 'Você é **Vendedor**:',
            audience: { roles: ['SELLER'], organizationTypes: ['REPRESENTACAO'] },
            items: [
              {
                text: 'Vê e trabalha só os **seus** leads; os leads que você cria já nascem seus.',
              },
              { text: 'Faz simulação, proposta e ficha de adesão, e marca Ganho ou Perdido.' },
              {
                text: 'No funil ADM você acompanha os seus clientes, mas quem move os cards é o Administrativo.',
              },
              {
                text: 'Cria tarefas para você mesmo e pode **pedir** tarefas para colegas pelo Chat.',
              },
              {
                text: 'Tem patente (Bronze a Diamante), definida pelo Dono ou pelo seu Supervisor.',
              },
            ],
          },
          {
            kind: 'list',
            title: 'Você é do **Administrativo**:',
            audience: {
              roles: ['BACKOFFICE'],
              organizationTypes: ['REPRESENTACAO'],
            },
            items: [
              {
                text: 'Trabalha no funil **ADM**: confere documentos, efetiva as cotas vendidas e escolhe o responsável por cada cliente.',
              },
              { text: 'Acompanha o **Pós-venda** dos clientes efetivados.' },
              {
                text: 'Não acessa o Comercial, o Ranking nem as Comissões — nem no computador, nem no celular.',
              },
              { text: 'Cria tarefas para qualquer pessoa ou para a fila de um setor.' },
              { text: 'Não gerencia equipe nem configurações da organização.' },
              { text: 'Tem patente (Bronze a Diamante), definida pelo Dono.' },
            ],
          },
          {
            kind: 'list',
            title: 'Você é **Supervisor**:',
            audience: { roles: ['MANAGER'], organizationTypes: ['REPRESENTACAO'] },
            items: [
              { text: 'Acompanha a equipe pelo painel de gestão e distribui leads.' },
              { text: 'Adiciona e desativa Vendedores, e define a meta e a patente deles.' },
              { text: 'Reabre leads perdidos, exclui leads e configura a Fila de Leads.' },
              { text: 'Confirma o % das comissões e marca como pagas.' },
              {
                text: 'Se o Dono te ligou a um time, você vê só os leads e as tarefas do seu time.',
              },
              { text: 'Tem patente (Bronze a Diamante), definida pelo Dono.' },
            ],
          },
          {
            kind: 'list',
            title: 'Você é **Dono**:',
            audience: { roles: ['ADMIN'], organizationTypes: ['REPRESENTACAO'] },
            items: [
              { text: 'Pode tudo o que o Supervisor pode, para a representação inteira.' },
              { text: 'Muda o papel e os setores das pessoas e monta os times dos Supervisores.' },
              {
                text: 'Edita os dados da organização, funis, administradoras, tipos de crédito, origens e tags.',
              },
              { text: 'Cria as chaves de API das integrações.' },
              {
                text: 'Define a patente de Supervisores, Administrativos e Vendedores. O Dono não tem patente.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: { organizationTypes: ['MASTER'] },
            text: 'Você está num **Master**: ele acompanha várias Representações. Acima dele pode existir uma **Diretoria**, que acompanha vários Masters.',
          },
          {
            kind: 'paragraph',
            audience: { organizationTypes: ['INCORPORADORA'] },
            text: 'Você está numa **Diretoria**: o nível acima do Master. Ela acompanha vários Masters e todas as Representações deles.',
          },
          {
            kind: 'list',
            title: 'Você é **Dono** da rede:',
            audience: { roles: ['ADMIN'], organizationTypes: NETWORK_ORGS },
            items: [
              { text: 'Acompanha os números de toda a rede no **Início**.' },
              { text: 'Confirma e marca como pagas as comissões dos vendedores da rede.' },
              {
                text: 'Monta a equipe própria em **Configurações → Equipe**: adiciona, desativa e reativa quem trabalha com você.',
              },
            ],
          },
          {
            kind: 'list',
            title: 'Você é **ADM** da rede:',
            audience: { roles: ['BACKOFFICE'], organizationTypes: NETWORK_ORGS },
            items: [
              { text: 'Vê tudo o que o Dono vê: os painéis e as comissões da rede.' },
              {
                text: 'Trabalha o **Comercial**, o **ADM** e o **Pós-venda** de todas as Representações pelo menu, num quadro só.',
              },
              {
                text: 'Recebe o aviso **Novo card no ADM** quando chega cliente no ADM de qualquer Representação.',
              },
              { text: 'Tudo o que você faz nas Representações fica no histórico com o seu nome.' },
            ],
          },
          {
            kind: 'list',
            title: 'Você **acompanha a rede**:',
            audience: { roles: ['MANAGER', 'SELLER'], organizationTypes: NETWORK_ORGS },
            items: [{ text: 'Acompanha os painéis e as comissões da rede, sem operar os funis.' }],
          },
          {
            kind: 'paragraph',
            audience: NETWORK,
            text: 'Quem é do Master entra nas Representações dele com acesso de **Dono**; quem é da Diretoria entra também nos Masters dela e nas Representações desses Masters. Dentro de uma Representação, o manual passa a mostrar o que o Dono faz.',
          },
        ],
      },
    ],
  },

  // ── Início ─────────────────────────────────────────────────────────────────
  {
    id: 'inicio',
    title: 'Início',
    summary: 'A primeira tela depois de entrar: o seu resumo do dia e as suas tarefas.',
    icon: 'home',
    topics: [
      {
        id: 'inicio-vendedor',
        title: 'O seu Início',
        audience: { none: ['reports.read', 'network.read'] },
        keywords: [
          'meta pessoal',
          'meta da representação',
          'agendamentos',
          'ticket',
          'funil adm',
          'parados',
          'tempo médio',
        ],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: '**Meta Pessoal do Mês** — quanto você já vendeu (**Realizado**) contra o seu objetivo e quanto falta.',
                audience: NOT_BACKOFFICE,
              },
              {
                text: '**Meta da Representação** — a produção de toda a equipe, a meta e o ritmo por dia útil para chegar lá.',
                audience: NOT_BACKOFFICE,
              },
              {
                text: '**Funil ADM** (com o nome que o Dono deu ao ADM) — um quadro por etapa com quantos clientes há nela e o tempo médio que eles estão ali, quantos cartões estão **parados há mais de 2 dias** e a lista **Há mais tempo na mesma etapa**. Clique num cliente da lista para abrir o cartão dele no ADM.',
                audience: BACKOFFICE,
              },
              {
                text: '**Tarefas** — as suas cinco tarefas mais urgentes, das atrasadas às de prazo mais próximo. Use **Ver tudo** para abrir a tela de Tarefas e **Filtrar** para escolher status e tipo.',
              },
              {
                text: 'Números do mês: **Agendamentos do Mês**, **Visitas Realizadas**, **Valor Total Ganho** e **Ticket Médio de Venda**.',
                audience: NOT_BACKOFFICE,
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: BACKOFFICE,
            text: 'Se o Dono desligar o ADM, o quadro do funil some do seu Início.',
          },
          {
            kind: 'tip',
            text: 'Na tabela de tarefas, o ícone do WhatsApp abre a conversa com o cliente e o olho abre a tarefa.',
          },
          {
            kind: 'tip',
            audience: SELLER,
            text: 'O botão **Ranking do mês** leva direto para o pódio.',
          },
        ],
      },
      {
        id: 'inicio-gestao',
        title: 'Visão da representação (gestão)',
        audience: { all: ['reports.read'], none: ['network.read'] },
        keywords: ['painel', 'dashboard', 'conversão', 'pipeline', 'parados', 'supervisores'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'No topo, escolha a visão: **Toda a representação**, **Meu time**, o time de um supervisor ou um vendedor específico. **Limpar filtro** volta ao geral.',
              },
              { text: 'Escolha o período: **Semana**, **Mês** ou **Mês anterior**.' },
              {
                text: 'Leia os cartões: **Leads em aberto**, **Novos leads**, **Taxa de conversão** e **Vendas** (com o % da meta e a projeção).',
              },
              {
                text: 'Em **Saúde do Pipeline**, veja o que precisa de atenção: leads **Sem vendedor**, **Parados +7 dias**, **Parados +14 dias** e **Fila pendente**.',
              },
              {
                text: 'Mais abaixo: **Funil de Conversão**, o funil do ADM (o título é **Funil** + o nome do ADM), **Pós-venda · inadimplência** e o desempenho de supervisores e vendedores. Clique num vendedor para filtrar a tela por ele.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'No quadro do funil do ADM você vê quantos clientes há em cada etapa, o tempo médio ali, os cartões **parados há mais de 2 dias** e a lista **Há mais tempo na mesma etapa** — clique num cliente para abrir o cartão dele no ADM. Com o ADM desligado, esse quadro não aparece.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Se o Dono te ligou a um time, os números mostram só o seu time.',
          },
        ],
      },
    ],
  },

  // ── Comercial ──────────────────────────────────────────────────────────────
  {
    id: 'comercial',
    title: 'Comercial: funil e leads',
    summary: 'Onde a venda acontece: cadastrar, organizar e acompanhar cada lead.',
    icon: 'funnel',
    audience: SALES_FUNNELS,
    topics: [
      {
        id: 'visao-geral',
        title: 'Como o funil funciona',
        keywords: ['kanban', 'etapa', 'estágio', 'coluna', 'card'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'A aba **Comercial** mostra os leads como cartões em colunas — cada coluna é uma etapa da venda. Conforme a negociação avança, você arrasta o cartão para a próxima coluna.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['SELLER'] },
            text: 'Você vê só os leads que são seus.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Você vê os leads da representação. Se o Dono te ligou a um time, vê os do seu time, os seus e os que estão sem responsável.',
          },
          {
            kind: 'list',
            title: 'Em cada cartão:',
            items: [
              { text: 'Nome, telefone (o ícone abre o WhatsApp), valor da cota e data.' },
              { text: 'Responsável, origem do lead e há quantos dias está na etapa.' },
            ],
          },
          {
            kind: 'tip',
            text: 'Acima das colunas aparecem o **Volume Total em Cotas**, o **Ticket Médio** e quantos leads estão ativos. Use os ícones **Kanban** e **Lista** para trocar entre colunas e tabela.',
          },
          {
            kind: 'tip',
            text: 'Se a representação tiver mais de um funil de vendas, escolha qual ver no seletor ao lado do título.',
          },
        ],
      },
      {
        id: 'criar-lead',
        title: 'Cadastrar um lead',
        audience: { all: ['lead.create'] },
        keywords: ['novo lead', 'cadastrar', 'cliente novo'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Clique em **+ Novo Lead**.' },
              {
                text: 'Preencha **Nome**, **Telefone** (com DDD), **Segmento**, **Valor do crédito (R$)**, **Quantidade de cotas** e **Origem**. **Observações** é opcional.',
              },
              {
                text: 'Em **Atribuir a**, escolha o vendedor responsável (ou deixe **Não atribuído**).',
                audience: ASSIGN,
              },
              {
                text: 'Clique em **Criar lead**. Ele entra na primeira etapa do funil e a ficha já abre.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: NO_ASSIGN,
            text: 'Os leads que você cadastra já ficam com você como responsável.',
          },
          {
            kind: 'warning',
            text: 'Não dá para ter dois leads com o mesmo telefone na organização. Se aparecer o aviso, procure o lead pela busca.',
          },
          {
            kind: 'tip',
            text: 'Se o botão **Criar lead** estiver apagado, faltam segmentos ou origens cadastrados — peça ao Dono para configurar em **Configurações → Organização**.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER', 'ADMIN'] },
            text: 'No ADM, o mesmo botão se chama **+ Novo Cliente** e a janela, **Novo Cliente** — os campos são os mesmos. Nos outros funis continua **+ Novo Lead**.',
          },
          {
            kind: 'paragraph',
            audience: SELLER,
            text: 'No ADM o botão **+ Novo Cliente** fica apagado para você: os clientes chegam lá sozinhos quando uma venda é ganha.',
          },
        ],
      },
      {
        id: 'mover',
        title: 'Mover um lead de etapa',
        audience: EDIT_LEADS,
        keywords: ['arrastar', 'etapa', 'estágio'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Clique e segure o cartão do lead.' },
              { text: 'Arraste até a coluna da nova etapa e solte.' },
            ],
          },
          {
            kind: 'tip',
            text: 'Também dá para mudar a etapa de dentro da ficha: clique na etapa desejada na barra **Etapas do Funil**.',
          },
        ],
      },
      {
        id: 'buscar-filtrar',
        title: 'Buscar e filtrar',
        keywords: ['busca', 'filtro', 'tag', 'perdido', 'ganho', 'em aberto', 'todos'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Digite em **Buscar por nome ou telefone...**. A busca também mostra leads ganhos e perdidos e, em **Em outros funis:**, onde mais aquele cliente aparece — clique para ir até lá.',
              },
              {
                text: 'Use o filtro de situação: **Em Aberto** (padrão), **Ganho** ou **Todos**.',
              },
              {
                text: 'Gestores têm também o filtro **Perdido**, para ver só os leads perdidos.',
                audience: { all: ['lead.manage_lost'] },
              },
              {
                text: 'Em **Todos os vendedores**, escolha um responsável para ver só os leads dele.',
                audience: ASSIGN,
              },
              {
                text: 'Em **Todas as tags**, marque uma ou mais tags. **Limpar seleção** tira o filtro.',
              },
            ],
          },
        ],
      },
      {
        id: 'distribuir',
        title: 'Escolher o responsável por um lead',
        audience: ASSIGN,
        keywords: ['atribuir', 'distribuir', 'responsável', 'trocar vendedor'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra a ficha do lead (clique no cartão).' },
              {
                text: 'Na aba **Ficha de Qualificação**, escolha a pessoa no campo **Responsável**.',
              },
              {
                text: 'A troca é salva na hora e fica registrada no histórico como **Responsável alterado**.',
              },
            ],
          },
          {
            kind: 'tip',
            text: 'A pessoa escolhida recebe a notificação **Novo lead atribuído a você**.',
          },
        ],
      },
      {
        id: 'ficha-lead',
        title: 'A ficha do lead',
        keywords: [
          'abas',
          'qualificação',
          'editar',
          'tags',
          'histórico',
          'comentário',
          'cpf',
          'mostrar',
          'lgpd',
        ],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Clique num cartão para abrir a ficha. Ela tem abas: **Ficha de Qualificação**, **Simulações**, **Adesão**, **Anexos** e **Chat** (no ADM e no Pós-venda aparece também **Checklist**).',
          },
          {
            kind: 'steps',
            title: 'Para editar os dados do cliente:',
            audience: EDIT_LEADS,
            steps: [
              { text: 'Na **Ficha de Qualificação**, clique em **Editar Atributos**.' },
              {
                text: 'Ajuste nome, telefone, e-mail, interesse, profissão, renda, estado civil, CPF e o que mais precisar. As mudanças são salvas sozinhas.',
              },
              { text: 'Clique em **Concluir Edição**.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Por segurança (LGPD), o **CPF** aparece mascarado na ficha — ex.: ***.456.789-**. Clique em **mostrar** para ver completo e em **esconder** para mascarar de novo; ao abrir outro lead, ele volta mascarado. No celular é igual. O CPF fica guardado criptografado.',
          },
          {
            kind: 'list',
            title: 'Na coluna da direita, o **Histórico**:',
            items: [
              {
                text: 'Mostra tudo o que aconteceu com o lead: criação, mudanças de etapa, propostas, tarefas, Ganho e Perdido.',
              },
              { text: 'Filtre por **Tudo**, **Comentários**, **Sistema** ou **WhatsApp**.' },
              {
                text: 'Escreva em **Adicionar comentário ou nota interna...** e clique em **Enviar** para deixar um recado para a equipe.',
                audience: EDIT_LEADS,
              },
            ],
          },
          {
            kind: 'tip',
            audience: EDIT_LEADS,
            text: 'Em **Tags**, use **Adicionar Tag** para marcar o lead e o × para tirar.',
          },
        ],
      },
      {
        id: 'tarefas-do-lead',
        title: 'Tarefas e registros dentro da ficha',
        audience: { all: ['lead.read', 'task.create'] },
        keywords: ['follow-up', 'reunião', 'ligação feita', 'visita feita'],
        blocks: [
          {
            kind: 'list',
            items: [
              { text: '**Nova Tarefa** cria uma tarefa ligada a este cliente.' },
              {
                text: '**Ligação de Follow-up** e **Agendar Reunião** criam na hora uma tarefa para amanhã, no mesmo horário.',
              },
              {
                text: '**Ligação feita** e **Visita feita** registram algo que você já fez, com um comentário. Contam para a corrida do Ranking.',
              },
              { text: '**Ver concluídas** mostra as tarefas já feitas.' },
            ],
          },
        ],
      },
      {
        id: 'mandar-pra-alguem',
        title: 'Mandar o lead para um colega',
        keywords: ['compartilhar', 'encaminhar', 'mandar pra alguém'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Na ficha do lead, clique em **Mandar pra alguém**.' },
              { text: 'Escolha a pessoa e escreva a mensagem.' },
              { text: 'Ela recebe no **Chat** uma mensagem direta com o cliente anexado.' },
            ],
          },
        ],
      },
      {
        id: 'transferir',
        title: 'Copiar o lead para outro funil',
        audience: { all: ['lead.create'] },
        keywords: ['transferir', 'duplicar', 'outro funil'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Na ficha do lead, abra **Transferir** e escolha o funil.' },
              { text: 'Uma cópia do lead é criada lá; o original continua onde estava.' },
            ],
          },
          {
            kind: 'paragraph',
            audience: SELLER,
            text: 'O funil ADM não aparece para você aqui: os clientes chegam lá sozinhos quando a venda é ganha.',
          },
        ],
      },
      {
        id: 'excluir',
        title: 'Excluir um lead',
        audience: { all: ['lead.delete'] },
        keywords: ['apagar', 'remover', 'deletar'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra a ficha do lead e clique em **Excluir Lead**.' },
              { text: 'Confirme em **Excluir**.' },
            ],
          },
          { kind: 'warning', text: 'A exclusão não pode ser desfeita.' },
        ],
      },
    ],
  },

  // ── Simulação e proposta ───────────────────────────────────────────────────
  {
    id: 'proposta',
    title: 'Simulação e proposta',
    summary: 'Monte a simulação, gere o PDF e mande o link da proposta ao cliente.',
    icon: 'proposal',
    audience: SALES_FUNNELS,
    topics: [
      {
        id: 'simular',
        title: 'Fazer uma simulação',
        audience: EDIT_LEADS,
        keywords: ['simulação', 'parcelas', 'entrada', 'prazo', 'tabela'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra a ficha do lead e vá na aba **Simulações**.' },
              { text: 'Clique em **Nova Simulação**.' },
              {
                text: 'Preencha **Valor de Entrada**, **Quantidade de Meses** e o **Valor das Parcelas**. **Nome da Tabela** é opcional.',
              },
              {
                text: 'Se as parcelas mudam ao longo do plano, use **Valor diferente a partir de uma parcela**.',
              },
              {
                text: 'Se faltar profissão, renda, estado civil ou CPF do cliente, o formulário pede — e já guarda no lead.',
              },
              { text: 'Confirme e aguarde a tela de análise terminar. Não feche a janela.' },
            ],
          },
          {
            kind: 'warning',
            text: 'O resultado é uma proposta **pré-aprovada** para apresentar ao cliente. A aprovação de verdade é sempre da administradora do consórcio.',
          },
        ],
      },
      {
        id: 'enviar-proposta',
        title: 'Mandar a proposta para o cliente',
        keywords: ['link', 'pdf', 'whatsapp', 'abriu a proposta'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Na aba **Simulações**, encontre a proposta.' },
              {
                text: 'Clique em **Copiar link** e cole no WhatsApp ou no e-mail do cliente. Ou use **Baixar PDF** para mandar o arquivo.',
              },
              {
                text: 'O cliente abre o link sem precisar de senha e vê a cota, a entrada, o prazo, as parcelas e o nome do consultor. Dados pessoais, como CPF e renda, não aparecem. No pé da página há o link para a **Política de Privacidade**.',
              },
            ],
          },
          {
            kind: 'tip',
            text: 'Quando o cliente abre o link, o responsável pelo lead recebe a notificação **Cliente abriu a proposta** — é a hora de ligar. Embaixo da proposta aparece quantas vezes ela foi aberta.',
          },
        ],
      },
    ],
  },

  // ── Ficha de adesão ────────────────────────────────────────────────────────
  {
    id: 'adesao',
    title: 'Ficha de adesão e cotas',
    summary: 'Os dados do plano, do cliente e os documentos para fechar a venda.',
    icon: 'adhesion',
    audience: LEADS,
    topics: [
      {
        id: 'preencher-ficha',
        title: 'Preencher a ficha de adesão',
        audience: EDIT_LEADS,
        keywords: [
          'adesão',
          'administradora',
          'grupo',
          'cota',
          'documentos',
          'anexos',
          'renomear anexo',
          'checklist',
        ],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra a ficha do lead e vá na aba **Adesão**.' },
              { text: 'Em **Venda**, confirme o **Vendedor**.' },
              {
                text: 'Em **Dados do plano**, preencha a cota: **Administradora / intermediação**, **Valor do bem**, **Tabela / plano**, **Tipo do bem**, **Prazo (meses)**, **Parcelas** e **Forma de pagamento** e, se já souber, **Grupo**, **Número da cota** e **Dia do vencimento do boleto**. **Código do bem**, **Entrada** e **Parcelas antecipadas** são opcionais.',
              },
              {
                text: 'Se já tiver o contrato, preencha também os dados dele (todos opcionais): **Nº do contrato/proposta**, **Data do contrato**, **Data do pagamento**, **Valor pago**, **Lance**, **Embutido (%)** e **Recursos próprios**.',
              },
              {
                text: 'Em **Comissão (%)**, informe o percentual de comissão da cota (ex.: 1,5). É uma previsão — a gestão (o Dono, o Supervisor ou o Master da rede) confirma depois.',
              },
              {
                text: 'Em **Dados pessoais**, preencha os dados do cliente. Digitando o **CEP atualizado**, o endereço é completado sozinho.',
              },
              {
                text: 'Em **Anexos**, clique em **Anexar arquivo**, escolha o arquivo e dê um nome a ele (ex.: "RG do cônjuge") — ou toque num atalho como **RG / CNH**, **CPF** ou **Comprovante de residência**. Anexe quantos a administradora pedir (PDF ou foto, até 10 MB cada); dá pra **Renomear** e **Apagar** depois.',
              },
              { text: 'Clique em **Salvar ficha**.' },
            ],
          },
          {
            kind: 'tip',
            text: 'O cartão **Checklist da adesão** no topo mostra quantos campos obrigatórios faltam. Quando completa, aparece **Pronto pra adesão**. Os anexos são livres: não entram nessa conta.',
          },
          {
            kind: 'paragraph',
            text: 'Em alguns funis a ficha pode ter menos campos — isso é configurado pela plataforma. Campo que não aparece não conta no checklist, não vai no texto nem no e-mail para a administradora e não impede o Ganho.',
          },
          {
            kind: 'paragraph',
            audience: { all: ['lead.update'], none: ['commission.manage'] },
            text: 'Depois que a comissão for confirmada, o campo **Comissão (%)** fica travado para você — só o Dono ou o Supervisor muda.',
          },
        ],
      },
      {
        id: 'parcelas',
        title: 'Prazo e parcelas da cota',
        audience: EDIT_LEADS,
        keywords: [
          'parcela',
          'parcelas',
          'prazo',
          'meses',
          'faixa',
          'parcela fixa',
          'outro valor',
          'contrato',
          'lance',
          'embutido',
          'recursos próprios',
        ],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Cada cota tem o **Prazo (meses)** e as **Parcelas**. As parcelas são escritas em faixas: **da** parcela, **até** a parcela e o valor.',
          },
          {
            kind: 'steps',
            title: 'Parcela fixa (o mesmo valor do começo ao fim):',
            steps: [
              { text: 'Preencha o **Prazo (meses)** — ex.: 200.' },
              {
                text: 'Em **Parcelas**, deixe uma faixa só: da **1** até a **200**, com o valor (ex.: R$ 534,92).',
              },
            ],
          },
          {
            kind: 'steps',
            title: 'Valor diferente em parte das parcelas:',
            steps: [
              {
                text: 'Na primeira faixa, coloque até onde vai o primeiro valor — ex.: da **1** até a **12**, R$ 800,00.',
              },
              {
                text: 'Clique em **+ Parcela com outro valor**. A nova faixa já começa na parcela seguinte (a **13**): complete até a **200** e o valor, R$ 534,92.',
              },
              { text: 'Para tirar uma faixa, clique no **×** ao lado dela.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'As faixas precisam estar em ordem, sem pular nem repetir parcela e com valor — se algo não bater, aparece **Confira as faixas** embaixo.',
          },
          {
            kind: 'paragraph',
            text: 'No celular, toque em **Parcelas** na cota: abre a folha **Parcelas**, com as mesmas faixas e o botão **Parcela com outro valor**. Toque em **Salvar** no fim.',
          },
          {
            kind: 'warning',
            text: '**Prazo (meses)** e **Parcelas** são obrigatórios para marcar o Ganho — a menos que o funil não tenha esses campos.',
          },
        ],
      },
      {
        id: 'varias-cotas',
        title: 'Venda com mais de uma cota',
        audience: EDIT_LEADS,
        keywords: ['cotas', 'adicionar cota', 'várias'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Em **Dados do plano**, clique em **+ Adicionar cota** (até 10).' },
              { text: 'Preencha cada cota na sua aba (**Cota 1**, **Cota 2**…).' },
              { text: 'Para tirar uma, use **Remover cota**.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Ao marcar Ganho, cada cota vira um cartão separado no ADM, com o próprio boleto, e gera a sua própria comissão.',
          },
        ],
      },
      {
        id: 'enviar-ficha',
        title: 'Enviar a ficha para a administradora',
        keywords: [
          'e-mail',
          'enviar ficha',
          'copiar ficha',
          'portal',
          'anexos',
          'gmail',
          'outlook',
          'cópia',
          'assunto',
          'número do contrato',
          'modelo',
        ],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Na aba **Adesão**, clique em **Enviar pra administradora** e confirme em **Enviar**.',
              },
              {
                text: 'O SyloCRM envia a ficha com todos os documentos anexados, com o seu nome no remetente.',
              },
              {
                text: 'Você recebe uma **cópia** no seu e-mail, e a **resposta** da administradora chega direto pra você — funciona com Gmail, Outlook ou qualquer outro.',
              },
            ],
          },
          {
            kind: 'list',
            title: 'Como o e-mail chega na administradora:',
            items: [
              {
                text: 'Assunto: **NOME DO CLIENTE - Nº DO CONTRATO** (o nome em maiúsculas e o **Nº do contrato/proposta** da cota; com várias cotas, os números vêm separados por **/**).',
              },
              {
                text: 'Corpo no modelo da administradora: **Representação**, **Vendedor (a)**, **Tabela**, **Plano**, **Duração**, **Crédito**, **Parcelas aproximadas**, **Data do contrato**, **Data do pagamento**, **Valor pago**, **Lance**, **Embutido**, **Recursos próprios**, **Horário para ligações**, **Preferência de alocação** e **Obs.**',
              },
              {
                text: 'Os dados pessoais do cliente **não** vão no corpo do e-mail — seguem nos documentos anexados.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Se a sua organização não envia pelo CRM, **Enviar pra administradora** abre o seu programa de e-mail já com o assunto e o corpo nesse modelo (o texto também fica copiado). Aí é só **anexar os documentos** e enviar.',
          },
          {
            kind: 'paragraph',
            text: 'Se o Dono cadastrou **E-mails da equipe em cópia** (em **Configurações → Administradoras**), eles também recebem cópia de toda ficha enviada.',
          },
          {
            kind: 'paragraph',
            text: 'O envio fica registrado no histórico do lead. Se os documentos passarem de uns 28 MB, o SyloCRM avisa: aí envie pelo seu e-mail e anexe à mão.',
          },
          {
            kind: 'tip',
            text: 'Se a administradora usa um portal, clique em **Copiar ficha** e cole lá. O **Copiar ficha** continua com a ficha completa, dados pessoais incluídos.',
          },
          {
            kind: 'warning',
            text: 'Para enviar, a administradora da cota precisa estar cadastrada com e-mail em **Configurações → Administradoras** (quem cadastra é o Dono).',
          },
        ],
      },
    ],
  },

  // ── Ganho e Perdido ────────────────────────────────────────────────────────
  {
    id: 'ganho-perdido',
    title: 'Ganho e Perdido',
    summary: 'Como fechar a venda, registrar uma perda e o que acontece depois.',
    icon: 'won',
    audience: { all: ['lead.update'], roles: ['SELLER', 'MANAGER', 'ADMIN'] },
    topics: [
      {
        id: 'ganho',
        title: 'Marcar como Ganho',
        keywords: ['venda fechada', 'ganhar', 'fechar venda', 'confete'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Leve o lead até a **última etapa** do funil — só lá aparece o botão.' },
              { text: 'Abra a ficha e clique em **Marcar como Ganho**.' },
              { text: 'Comemore: aparece o confete e a mensagem de parabéns.' },
            ],
          },
          {
            kind: 'list',
            title: 'O que acontece em seguida:',
            items: [
              {
                text: 'Uma cópia do cliente vai para a primeira etapa do funil **ADM**, levando a ficha de adesão e os documentos. Você continua como responsável.',
              },
              { text: 'Se a ficha tem várias cotas, cada cota vira um cartão no ADM.' },
              {
                text: 'Se o Dono desligou o ADM, a cópia vai direto para o **Pós-venda**; com os dois desligados, nenhuma cópia é criada.',
              },
              {
                text: 'Cada cota gera uma comissão prevista para o vendedor — mesmo com o ADM ou o Pós-venda desligado.',
              },
              { text: 'A venda conta para a meta e para o ranking do mês.' },
            ],
          },
          {
            kind: 'tip',
            text: 'Marcou por engano? Abra a ficha e clique em **Reabrir Lead**. As comissões ainda não pagas daquela venda são apagadas.',
          },
        ],
      },
      {
        id: 'perdido',
        title: 'Marcar como Perdido',
        keywords: ['perder', 'motivo da perda', 'desistiu'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra a ficha e clique em **Marcar como Perdido**.' },
              {
                text: 'Escreva o motivo (ex.: achou a parcela alta, fechou com o banco). O motivo é obrigatório e ajuda o gestor a ver onde o time perde venda.',
              },
              { text: 'Confirme. O lead sai da visão **Em Aberto**.' },
            ],
          },
          {
            kind: 'warning',
            audience: { none: ['lead.manage_lost'] },
            text: 'Só o Dono e o Supervisor conseguem reabrir um lead perdido. Você ainda encontra os seus perdidos no filtro **Todos**.',
          },
        ],
      },
      {
        id: 'reabrir',
        title: 'Reabrir um lead perdido',
        audience: { all: ['lead.manage_lost'] },
        keywords: ['reabrir', 'recuperar', 'perdido'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'No funil, escolha o filtro **Perdido**.' },
              { text: 'Abra o lead — o motivo da perda aparece no topo.' },
              { text: 'Clique em **Reabrir Lead**. Ele volta para a etapa em que estava.' },
            ],
          },
        ],
      },
    ],
  },

  // ── ADM ────────────────────────────────────────────────────────────────────
  {
    id: 'adm',
    title: 'ADM (administrativo)',
    summary: 'A conferência e a efetivação das cotas vendidas.',
    icon: 'backoffice',
    audience: LEADS,
    topics: [
      {
        id: 'como-funciona',
        title: 'Como o ADM funciona',
        keywords: ['conferência', 'efetivado', 'enviado', 'checado', 'pendência'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Toda venda ganha no Comercial cai sozinha no ADM. As etapas de fábrica são: **Conferência de documentos**, **Enviado**, **Checado**, **Pendência** e **Efetivado** — o Dono pode renomear o funil e ajustar as etapas.',
          },
          {
            kind: 'paragraph',
            text: 'Enquanto ninguém ganhou uma venda, o ADM aparece vazio — ele é criado na primeira venda.',
          },
          {
            kind: 'paragraph',
            text: 'Se o Dono desligar o ADM, ele some do menu e a aba mostra o aviso de funil desligado. Os cartões que já estavam lá ficam guardados e voltam quando ele for religado.',
          },
        ],
      },
      {
        id: 'acompanhar',
        title: 'Acompanhar os seus clientes no ADM',
        audience: SELLER,
        blocks: [
          {
            kind: 'paragraph',
            text: 'No ADM você vê os seus clientes, mas quem move os cartões e marca o checklist é o Administrativo.',
          },
          {
            kind: 'list',
            title: 'O que você continua fazendo no lead:',
            items: [
              { text: 'Comentar no histórico e conversar no Chat do cliente.' },
              { text: 'Completar a ficha de adesão e anexar documentos.' },
              { text: 'Gerar propostas.' },
            ],
          },
        ],
      },
      {
        id: 'ficha-adm',
        title: 'A ficha do cliente no ADM',
        audience: BACKOFFICE,
        keywords: ['ficha', 'responsável', 'histórico', 'busca', 'cliente', 'novo cliente'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Você vê os clientes do ADM de toda a representação. Clique num cartão para abrir a ficha: ela tem as abas **Ficha de Qualificação**, **Simulações**, **Adesão**, **Anexos**, **Chat** e **Checklist**.',
          },
          {
            kind: 'list',
            items: [
              {
                text: 'Busque um cliente em **Buscar por nome ou telefone...**.',
              },
              {
                text: 'O **CPF** do cliente aparece mascarado (ex.: ***.456.789-**): clique em **mostrar** para ver completo e em **esconder** para mascarar de novo.',
              },
              {
                text: 'Para cadastrar um cliente direto no ADM, clique em **+ Novo Cliente**, preencha **Nome**, **Telefone** (com DDD), **Segmento**, **Valor do crédito (R$)**, **Quantidade de cotas** e **Origem** e clique em **Criar lead**. Ele entra na primeira etapa do ADM. Não dá para ter dois clientes com o mesmo telefone na organização.',
                audience: { all: ['lead.create'] },
              },
              {
                text: 'Na **Ficha de Qualificação**, troque o **Responsável** pelo cliente, se precisar.',
                audience: ASSIGN,
              },
              {
                text: 'No **Histórico**, à direita, veja tudo o que aconteceu e deixe comentários para a equipe.',
              },
              {
                text: 'Use **Mandar pra alguém** ou a aba **Chat** para falar com o vendedor sobre o cliente.',
              },
            ],
          },
        ],
      },
      {
        id: 'operar',
        title: 'Conferir e efetivar uma cota',
        audience: ADM_OPERATORS,
        keywords: ['checklist', 'efetivar', 'boleto', 'documentos conferidos'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Abra o cartão e vá na aba **Checklist**.' },
              {
                text: 'Marque os itens conforme avança: **Documentos conferidos**, **Proposta digitada na administradora** (o cartão vai para **Enviado**), **Boleto da 1ª parcela enviado ao cliente** e **Grupo e cota informados (efetivada)** (o cartão vai para **Efetivado**).',
              },
              {
                text: 'Com tudo marcado, clique em **Marcar como Ganho**. O cliente segue para o **Pós-venda** (se ele estiver ligado).',
              },
            ],
          },
          {
            kind: 'warning',
            text: 'O checklist move o cartão pelo **nome** da etapa. Se o Dono renomear ou remover as etapas **Enviado** ou **Efetivado**, os itens continuam valendo, mas o cartão deixa de andar sozinho — mova à mão.',
          },
          {
            kind: 'tip',
            text: 'Cada item marcado mostra quem marcou e quando. Se algo travou, mova o cartão para **Pendência** e chame o vendedor pelo Chat do cliente.',
          },
          {
            kind: 'paragraph',
            text: 'O Ganho no ADM não conta de novo como venda na meta nem no ranking.',
          },
        ],
      },
    ],
  },

  // ── Pós-venda ──────────────────────────────────────────────────────────────
  {
    id: 'pos-venda',
    title: 'Pós-venda',
    summary: 'Acompanhe o cliente depois da efetivação: boas-vindas, boletos e contemplação.',
    icon: 'postSale',
    audience: POST_SALE_FUNNEL,
    topics: [
      {
        id: 'como-funciona',
        title: 'Como o Pós-venda funciona',
        keywords: ['boas-vindas', 'boleto', 'atrasado', 'contemplado', 'inadimplência'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Quando uma cota é efetivada no ADM, o cliente entra no Pós-venda. As etapas de fábrica são: **Boas-vindas**, **Aguardando 1º boleto**, **Em dia**, **Atrasado** e **Contemplado** — o Dono pode renomear o funil e ajustar as etapas.',
          },
          {
            kind: 'paragraph',
            text: 'Se o Dono desligar o Pós-venda, ele some do menu e os cartões ficam guardados até ele ser religado.',
          },
          {
            kind: 'list',
            title: 'Itens do checklist (aba **Checklist**):',
            items: [
              { text: '**Boas-vindas feitas** — o cartão vai para **Aguardando 1º boleto**.' },
              { text: '**1ª parcela paga** — vai para **Em dia**.' },
              {
                text: '**Participou da 1ª assembleia**, **2ª parcela paga** e **3ª parcela paga**.',
              },
              { text: '**Contemplado** — vai para **Contemplado**.' },
            ],
          },
          {
            kind: 'warning',
            text: 'O checklist e as parcelas movem o cartão pelo **nome** da etapa. Se o Dono renomear ou remover **Aguardando 1º boleto**, **Em dia**, **Atrasado** ou **Contemplado**, o cartão deixa de andar sozinho — e, sem a etapa **Atrasado**, o painel deixa de contar a inadimplência.',
          },
        ],
      },
      {
        id: 'parcela',
        title: 'Conferir se o cliente pagou a parcela',
        audience: EDIT_LEADS,
        keywords: ['pagou', 'não pagou', 'parcela do mês'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'No dia seguinte ao vencimento do boleto (o dia informado na ficha de adesão), chega uma tarefa perguntando se o cliente pagou.',
              },
              { text: 'Abra o cartão, aba **Checklist**, e responda **Pagou** ou **Não pagou**.' },
              { text: '**Não pagou** leva o cartão para **Atrasado**.' },
            ],
          },
        ],
      },
    ],
  },

  // ── Tarefas ────────────────────────────────────────────────────────────────
  {
    id: 'tarefas',
    title: 'Tarefas',
    summary: 'Ligações, reuniões, visitas e pendências com prazo.',
    icon: 'tasks',
    audience: TASKS,
    topics: [
      {
        id: 'criar',
        title: 'Criar uma tarefa',
        audience: { all: ['task.create'] },
        keywords: ['nova atividade', 'agendar', 'lembrete', 'prazo'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Em **Tarefas**, clique em **Nova atividade**.' },
              {
                text: 'Dê um **Título** e escolha o **Tipo**: Ligação, Reunião, Visita, Follow-up, Tarefa ou Pendência.',
              },
              {
                text: 'Em **Lead / Cliente**, ligue a tarefa a um cliente ou deixe como tarefa avulsa.',
              },
              {
                text: 'Em **Responsável**, escolha uma pessoa ou a fila de um setor (**Fila Vendas**, **Fila ADM**, **Fila Pós-venda**) — na fila, quem pegar primeiro fica com ela.',
                audience: { all: ['task.assign'] },
              },
              {
                text: 'Defina **Data & Horário** (ou marque **Sem prazo**) e clique em **Criar atividade**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: { all: ['task.create'], none: ['task.assign'] },
            text: 'As tarefas que você cria aqui ficam com você. Para pedir algo a um colega, use **Pedir tarefa** no Chat.',
          },
        ],
      },
      {
        id: 'acompanhar',
        title: 'Acompanhar e concluir',
        keywords: ['concluir', 'calendário', 'atrasada', 'pendente', 'editar', 'excluir'],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'Filtre por **Todos**, **Pendente**, **Em andamento**, **Concluída** ou **Atrasada**, e busque em **Buscar atividades...**.',
              },
              {
                text: 'Troque entre **Lista** e **Calendário**; no calendário, clique num dia para ver as tarefas dele.',
              },
              { text: 'Clique no círculo da linha para concluir (ou reabrir) uma tarefa.' },
              {
                text: 'Clique na tarefa para ver os detalhes, **Concluir**, **Editar** ou **Excluir**.',
                audience: { all: ['task.update'] },
              },
            ],
          },
          {
            kind: 'warning',
            audience: { all: ['task.delete'] },
            text: '**Excluir** apaga a tarefa na hora, sem pedir confirmação.',
          },
          {
            kind: 'paragraph',
            audience: SELLER,
            text: 'Você vê as tarefas que são suas, as que você criou ou pediu, e as da fila do seu setor que ainda ninguém pegou.',
          },
        ],
      },
      {
        id: 'fila-setor',
        title: 'Pegar uma tarefa da fila do setor',
        audience: { all: ['task.update'] },
        keywords: ['pegar', 'fila', 'setor'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Tarefas de fila aparecem com a etiqueta **Fila Vendas**, **Fila ADM** ou **Fila Pós-venda**.',
              },
              { text: 'Clique em **Pegar**. A tarefa passa a ser sua.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Só quem é do setor (ou um gestor) pode pegar. Se alguém pegou antes, aparece o aviso **Outra pessoa já pegou esta tarefa.**',
          },
        ],
      },
    ],
  },

  // ── Chat ───────────────────────────────────────────────────────────────────
  {
    id: 'chat',
    title: 'Chat',
    summary: 'Converse com a equipe sobre cada cliente ou direto com um colega.',
    icon: 'chat',
    audience: TASKS,
    topics: [
      {
        id: 'conversas',
        title: 'Conversas de cliente e diretas',
        keywords: ['mensagem', 'conversa', 'nova conversa', 'não lidas'],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: '**Clientes** — uma conversa por cliente, compartilhada por vendas, ADM e pós-venda. Ela começa na aba **Chat** da ficha do lead.',
              },
              {
                text: '**Diretas** — conversa só entre você e um colega. Clique em **Nova conversa** e escolha a pessoa.',
              },
            ],
          },
          {
            kind: 'steps',
            title: 'Para conversar:',
            steps: [
              { text: 'Escolha a conversa na lista (o número mostra as mensagens não lidas).' },
              {
                text: 'Escreva em **Escreva uma mensagem…**. **Enter** envia; **Shift + Enter** pula linha.',
              },
              { text: 'No cartão do cliente, **abrir ficha** leva direto ao lead.' },
            ],
          },
        ],
      },
      {
        id: 'arquivar',
        title: 'Arquivar uma conversa',
        keywords: ['arquivar', 'arquivadas', 'desarquivar', 'esconder conversa', 'apagar conversa'],
        blocks: [
          {
            kind: 'steps',
            title: 'No computador:',
            steps: [
              { text: 'Abra a conversa e clique em **Arquivar**, no topo.' },
              {
                text: 'Para ver as arquivadas, use a aba **Arquivadas**, ao lado de **Todas**, **Clientes** e **Diretas**.',
              },
              { text: 'Para trazer de volta, abra a conversa e clique em **Desarquivar**.' },
            ],
          },
          {
            kind: 'steps',
            title: 'No celular:',
            steps: [
              { text: 'Dentro da conversa, toque em **Arquivar**.' },
              {
                text: 'Na lista, toque em **Ver arquivadas** para encontrá-las; dentro dela, **Desarquivar** devolve a conversa à lista.',
              },
            ],
          },
          {
            kind: 'list',
            title: 'Bom saber:',
            items: [
              {
                text: 'Arquivar some com a conversa **só da sua lista** — o resto da equipe continua vendo normalmente.',
              },
              { text: 'Se chegar mensagem nova, ela volta sozinha para a lista.' },
              { text: 'Arquivar marca a conversa como lida.' },
              {
                text: 'Nada é apagado: as mensagens continuam lá. Não existe apagar conversa.',
              },
            ],
          },
        ],
      },
      {
        id: 'pedir-tarefa',
        title: 'Pedir uma tarefa pelo Chat',
        keywords: ['pedir tarefa', 'pendência', 'pedir ajuda'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Dentro da conversa de um cliente, clique em **Pedir tarefa**.' },
              {
                text: 'Escreva **O que precisa ser feito** e, se quiser, os **Detalhes** e um prazo.',
              },
              {
                text: 'Em **Pra quem**, escolha a fila de um setor (quem pegar primeiro) ou uma pessoa.',
              },
              {
                text: 'Clique em **Pedir**. A tarefa aparece na conversa com o botão **Pegar** ou **Concluir**.',
              },
            ],
          },
        ],
      },
    ],
  },

  // ── Ranking ────────────────────────────────────────────────────────────────
  {
    id: 'ranking',
    title: 'Ranking e corrida',
    summary: 'O pódio de vendas e a corrida de ligações e visitas.',
    icon: 'ranking',
    audience: { none: ['network.read'], roles: ['SELLER', 'MANAGER', 'ADMIN'] },
    topics: [
      {
        id: 'como-funciona',
        title: 'Como o ranking funciona',
        keywords: ['pódio', 'corrida', 'ligações', 'visitas', 'classificação', 'tela cheia'],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: '**Vendas** — o pódio dos vendedores pelo valor ganho no período; o desempate é pelo número de clientes e depois pela ofensiva.',
              },
              {
                text: '**Ligações e visitas** — uma corrida com as tarefas de Ligação e Visita **concluídas** no período.',
              },
              { text: 'Escolha **Semana** (segunda a domingo) ou **Mês**.' },
              { text: 'Só Vendedores entram no ranking.' },
            ],
          },
          {
            kind: 'tip',
            text: 'Use **Tela cheia (modo apresentação)** para mostrar o ranking numa TV. Ele se atualiza sozinho a cada minuto.',
          },
        ],
      },
    ],
  },

  // ── Metas ──────────────────────────────────────────────────────────────────
  {
    id: 'metas',
    title: 'Metas',
    summary: 'Onde cada meta é definida e o que conta como venda.',
    icon: 'goals',
    audience: { none: ['network.read'] },
    topics: [
      {
        id: 'o-que-conta',
        title: 'O que conta para a meta',
        keywords: ['meta', 'vendido', 'realizado'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Conta como venda o valor do crédito dos leads marcados como **Ganho** no Comercial, dentro do mês corrente. O Ganho no ADM e no Pós-venda não conta de novo.',
          },
        ],
      },
      {
        id: 'meta-pessoal',
        title: 'Definir a sua meta pessoal',
        audience: { roles: ['SELLER', 'MANAGER', 'ADMIN'] },
        keywords: ['meta pessoal', 'objetivo'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Abra o seu **Perfil** (cartão no pé do menu) e clique em **Editar Perfil**.',
              },
              { text: 'Preencha **Meta pessoal do mês** e clique em **Salvar alterações**.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'A meta pessoal é sua; a meta que o gestor define para você aparece no Início como **Meta na equipe**.',
          },
        ],
      },
      {
        id: 'meta-equipe',
        title: 'Definir a meta de alguém da equipe',
        audience: { all: ['team.goal_update'] },
        keywords: ['meta de vendas', 'meta da equipe'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Equipe** e clique na pessoa.' },
              { text: 'Preencha **Meta de vendas** (em R$) e clique em **Salvar**.' },
            ],
          },
          {
            kind: 'paragraph',
            audience: { roles: ['ADMIN'] },
            text: 'Você define a meta de Supervisores, Administrativos e Vendedores.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Você define a meta dos Vendedores.',
          },
          { kind: 'paragraph', text: 'Ninguém define a própria meta por aqui.' },
        ],
      },
      {
        id: 'meta-organizacao',
        title: 'Definir a meta da organização',
        audience: OWNER_SETTINGS,
        keywords: ['meta mensal', 'meta da representação'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Organização**.' },
              {
                text: 'Em **Meta da organização**, preencha **Meta mensal de vendas** e clique em **Salvar meta**.',
              },
            ],
          },
          {
            kind: 'tip',
            text: 'Sem essa meta, o sistema usa a soma das metas da equipe.',
          },
        ],
      },
    ],
  },

  // ── XP e ofensiva ──────────────────────────────────────────────────────────
  {
    id: 'xp',
    title: 'Nível, XP e ofensiva',
    summary: 'Como você ganha pontos e mantém a sequência de dias ativos.',
    icon: 'ranking',
    audience: LEADS,
    topics: [
      {
        id: 'xp',
        title: 'XP e nível',
        keywords: ['pontos', 'nível', 'experiência', 'conquistas', 'mural'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'Você ganha XP com o trabalho do dia a dia. O XP sobe o seu nível e aparece no seu **Perfil**, em **Nível & Evolução** e **XP do Mês**.',
          },
          {
            kind: 'list',
            title: 'Quanto vale cada ação:',
            audience: { roles: ['SELLER', 'MANAGER', 'ADMIN'] },
            items: [
              { text: 'Lead atendido: +2 · Simulação: +3 · Proposta enviada: +5' },
              { text: 'Cota fechada: +40 · Dia de ofensiva: +5' },
              { text: 'Conquistas do **Mural de Conquistas**: bônus de 100 a 1000' },
            ],
          },
          {
            kind: 'list',
            title: 'Quanto vale cada ação:',
            audience: { roles: ['BACKOFFICE'] },
            items: [
              { text: 'Cota efetivada: +30 · Item de checklist: +3 · Parcela conferida: +4' },
              { text: 'Documento anexado: +2 · Tarefa concluída: +2 · Dia de ofensiva: +5' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Níveis: 1 (0 XP), 2 (500), 3 (1.000), 4 (2.200) e 5 (4.000 XP — Lenda Sylo).',
          },
        ],
      },
      {
        id: 'ofensiva',
        title: 'Ofensiva (dias seguidos)',
        keywords: ['ofensiva', 'sequência', 'streak', 'recorde'],
        blocks: [
          {
            kind: 'paragraph',
            text: 'A ofensiva conta quantos dias seguidos você trabalhou no CRM. Vale: mover um lead de etapa, ganhar uma venda, gerar proposta, comentar, concluir uma tarefa ou registrar uma ligação ou visita.',
          },
          {
            kind: 'list',
            items: [
              {
                text: 'Sábado e domingo sem atividade não quebram a sequência (e contam se você trabalhar).',
              },
              { text: 'A ofensiva só zera quando passa um dia útil inteiro sem atividade.' },
            ],
          },
        ],
      },
    ],
  },

  // ── Patentes ───────────────────────────────────────────────────────────────
  // Todos menos o Dono têm patente (roleHasTier); só quem está acima define
  // (Dono → Supervisor, Administrativo e Vendedor; Supervisor → Vendedor).
  {
    id: 'patentes',
    title: 'Patentes',
    summary: 'Bronze, Prata, Ouro, Platina e Diamante — o nível de cada pessoa na equipe.',
    icon: 'tier',
    topics: [
      {
        id: 'sua-patente',
        title: 'A sua patente',
        audience: {
          roles: ['SELLER', 'BACKOFFICE', 'MANAGER'],
          organizationTypes: ['REPRESENTACAO'],
        },
        keywords: ['bronze', 'prata', 'ouro', 'platina', 'diamante', 'nível'],
        blocks: [
          {
            kind: 'paragraph',
            audience: SELLER,
            text: 'A sua patente é definida pelo Dono ou pelo seu Supervisor.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['BACKOFFICE', 'MANAGER'] },
            text: 'A sua patente é definida pelo Dono.',
          },
          {
            kind: 'paragraph',
            text: 'Ela muda a cor do anel em volta da sua foto, a etiqueta no Início e no Perfil e o fundo do seu banner.',
          },
          {
            kind: 'paragraph',
            text: 'A ordem é: **Bronze**, **Prata**, **Ouro**, **Platina** e **Diamante**. Quem entra na equipe começa em Bronze. O XP não muda a patente sozinho — ninguém define a própria patente; quem sobe é quem está acima de você.',
          },
          {
            kind: 'paragraph',
            text: 'Se você estiver em **Sem nível**, fica sem anel colorido e sem selo.',
          },
        ],
      },
      {
        id: 'definir-patente',
        title: 'Definir a patente de alguém da equipe',
        audience: { all: ['team.tier_update'] },
        keywords: ['patente', 'promover', 'bronze', 'diamante'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Equipe** e clique na pessoa.' },
              {
                text: 'Escolha a **Patente** — de **Bronze** a **Diamante**, ou **Sem nível** para deixar a pessoa sem anel colorido e sem selo — e clique em **Salvar**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: { roles: ['ADMIN'] },
            text: 'Você define a patente de Supervisores, Administrativos e Vendedores. O Dono não tem patente.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Você define a patente dos Vendedores. A sua e a dos Administrativos quem define é o Dono.',
          },
          { kind: 'paragraph', text: 'Ninguém define a própria patente.' },
        ],
      },
    ],
  },

  // ── Comissões ──────────────────────────────────────────────────────────────
  // Todo mundo menos o Administrativo (showsCommissionsTab). Dono e Supervisor
  // gerenciam a equipe (commission.manage); o Master e a Diretoria, a rede
  // (network.read).
  {
    id: 'comissoes',
    title: 'Comissões',
    summary: 'A previsão do que cada cota vendida vai render e quando.',
    icon: 'commission',
    audience: COMMISSIONS,
    topics: [
      {
        id: 'como-funciona',
        title: 'Como as comissões funcionam',
        keywords: ['comissão', 'sexta', 'previsão', 'prevista', 'confirmada', 'paga'],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'Cada cota vendida gera uma comissão quando o lead é marcado como **Ganho** no Comercial.',
              },
              {
                text: 'O valor é o **% da cota × o crédito da cota**. O % vem do campo **Comissão (%)** da ficha de adesão, preenchido pelo vendedor.',
              },
              {
                text: 'A data é uma previsão: normalmente a **sexta-feira seguinte** ao Ganho.',
              },
              {
                text: 'A situação passa por **Prevista** (aguardando confirmação do %), **Confirmada** (a pagar) e **Paga**.',
              },
              {
                text: 'Se o lead for reaberto, as comissões ainda não pagas daquela venda são apagadas.',
              },
            ],
          },
          {
            kind: 'tip',
            audience: { roles: ['SELLER'] },
            text: 'Toda sexta de manhã chega um aviso com a previsão das suas comissões do dia.',
          },
          {
            kind: 'tip',
            audience: MANAGE_COMMISSIONS,
            text: 'Toda sexta de manhã chega o aviso **Comissões a pagar hoje**, com o total da equipe. No celular, tocar no aviso abre as comissões já na visão **Equipe**.',
          },
          {
            kind: 'tip',
            audience: NETWORK,
            text: 'Toda sexta de manhã chega o aviso **Comissões a pagar hoje**, com o total de todas as representações da rede.',
          },
        ],
      },
      {
        id: 'minhas',
        title: 'Ver as suas comissões',
        audience: SELLS,
        keywords: ['minhas comissões', 'quanto vou receber'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Clique em **Minhas comissões** no menu.' },
              {
                text: 'Veja os cartões: **Previsão para** a próxima sexta, **Previstas**, **Confirmadas** e **Pagas**.',
              },
              {
                text: 'Na tabela, cada linha é uma cota: cliente, crédito, %, comissão estimada, pagamento previsto e situação. **Falta o %** indica que o percentual não foi preenchido na ficha.',
              },
              {
                text: 'Em **Período**, escolha um mês para ver o que tem pagamento previsto nele.',
              },
              { text: 'Clique no cliente para abrir o lead.' },
            ],
          },
          {
            kind: 'paragraph',
            audience: { roles: ['SELLER'] },
            text: 'Para corrigir um %, ajuste o campo **Comissão (%)** na ficha de adesão — enquanto a comissão ainda não tiver sido confirmada. Depois disso, só o Dono ou o Supervisor muda.',
          },
        ],
      },
      {
        id: 'equipe',
        title: 'Confirmar e pagar as comissões da equipe',
        audience: MANAGE_COMMISSIONS,
        keywords: ['confirmar', 'marcar paga', 'desfazer pagamento', 'editar comissão'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Em **Minhas comissões**, troque para **Equipe**.' },
              { text: 'Filtre por **Vendedor**, **Status** e **Período** se quiser.' },
              {
                text: 'Confira o % de cada cota e clique em **Confirmar**. (Sem o %, não dá para confirmar — use **Editar**.)',
              },
              {
                text: 'Em **Editar**, ajuste a **Comissão (%)** e o **Pagamento previsto**. O novo % também é gravado na ficha de adesão.',
              },
              {
                text: 'Depois de pagar, clique em **Marcar paga**. Errou? Use **Desfazer pagamento**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: { roles: ['ADMIN'] },
            text: 'Você vê as comissões de todos os vendedores da representação.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Se o Dono te ligou a um time, o filtro **Vendedor** mostra só o seu time: você vê e confirma as comissões do seu time e as suas.',
          },
          {
            kind: 'tip',
            text: 'No celular é igual: na aba **Comissões**, troque para **Equipe** e toque numa comissão para confirmar, ajustar o % e a data ou marcar como paga.',
          },
        ],
      },
      {
        id: 'rede',
        title: 'Comissões da rede (Master e Diretoria)',
        audience: NETWORK,
        keywords: ['rede', 'master', 'diretoria', 'representação', 'confirmar', 'marcar paga'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Clique em **Comissões** no menu. A tela abre em **Comissões da rede**.' },
              {
                text: 'Filtre por **Representação**, **Vendedor**, **Status** e **Período**. A tabela mostra de qual representação é cada cota.',
              },
              {
                text: 'Confira o % de cada cota e clique em **Confirmar**. (Sem o %, não dá para confirmar — use **Editar**.)',
              },
              {
                text: 'Em **Editar**, ajuste a **Comissão (%)** e o **Pagamento previsto**.',
              },
              {
                text: 'Depois de pagar, clique em **Marcar paga**. Errou? Use **Desfazer pagamento**.',
              },
            ],
          },
          {
            kind: 'tip',
            text: 'No celular, a aba **Comissões** abre direto na visão da rede, com os mesmos filtros. Toque numa comissão para confirmar, ajustar o % e a data ou marcar como paga.',
          },
          {
            kind: 'paragraph',
            text: 'Daqui você não abre o lead: ele pertence à representação. Na Diretoria, a lista junta as comissões de todos os Masters dela.',
          },
        ],
      },
    ],
  },

  // ── Notificações ───────────────────────────────────────────────────────────
  {
    id: 'notificacoes',
    title: 'Notificações',
    summary: 'O sininho, os avisos do navegador e o som.',
    icon: 'bell',
    topics: [
      {
        id: 'sininho',
        title: 'O sininho',
        keywords: ['sino', 'avisos', 'marcar como lidas'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Clique no sininho no pé do menu. O número mostra quantas notificações são novas.',
              },
              { text: 'Clique numa notificação para abrir a tarefa ou o lead.' },
              { text: 'Use **Marcar todas como lidas** para limpar.' },
            ],
          },
          {
            kind: 'list',
            title: 'Você é avisado quando:',
            items: [
              {
                text: 'Alguém te atribui uma tarefa ou manda uma para a fila do seu setor.',
                audience: TASKS,
              },
              { text: 'Uma tarefa sua vence em 1 hora ou fica atrasada.', audience: TASKS },
              { text: 'Alguém conclui uma tarefa que você criou.', audience: TASKS },
              { text: 'Um lead novo é atribuído a você.', audience: LEADS },
              {
                text: 'Chega um lead pela integração sem responsável.',
                audience: { all: ['lead_queue.manage'] },
              },
              {
                text: 'A fila de leads te oferece um lead (aceite antes do tempo acabar).',
                audience: LEADS,
              },
              { text: 'O cliente abre a proposta que você mandou.', audience: LEADS },
              {
                text: 'Chega um card no ADM de qualquer Representação da rede (**Novo card no ADM**, com o nome da Representação). Clicar abre o **ADM** da rede com o card aberto.',
                audience: NETWORK_ADM,
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: NETWORK_ADM,
            text: 'Para desligar esse aviso, em **Configurações → Notificações** use a opção **Novo card no ADM da rede**.',
          },
        ],
      },
      {
        id: 'navegador',
        title: 'Avisos do navegador e som',
        keywords: ['push', 'som', 'permitir notificações', 'navegador'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Notificações**.' },
              {
                text: 'Clique em **Permitir notificações** e aceite o pedido do navegador. Se aparecer **Bloqueadas pelo navegador**, clique no cadeado ao lado do endereço do site e libere as notificações.',
              },
              {
                text: 'Ligue ou desligue cada tipo de aviso e o **Aviso sonoro** (dá para testar o som).',
              },
              { text: 'Clique em **Salvar notificações**.' },
            ],
          },
          {
            kind: 'tip',
            text: 'No computador, o aviso do navegador aparece quando o SyloCRM está aberto em alguma aba. Para receber com tudo fechado, use o app do celular.',
          },
        ],
      },
    ],
  },

  // ── App do celular ─────────────────────────────────────────────────────────
  {
    id: 'celular',
    title: 'App do celular',
    summary: 'O SyloCRM no celular, com avisos mesmo com o app fechado.',
    icon: 'phone',
    topics: [
      {
        id: 'visual',
        title: 'O visual do app',
        keywords: ['visual', 'barra de abas', 'cápsula', 'novo app'],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'O app segue o visual do CRM no computador: cartões brancos, números em destaque e botões na cor da marca.',
              },
              {
                text: 'As abas ficam numa **barra flutuante** em formato de cápsula, no pé da tela; a aba em que você está fica destacada.',
              },
              {
                text: 'As janelas que sobem de baixo (como **Parcelas** ou **Foto de perfil**) ficam soltas das bordas, com cantos arredondados. Toque fora delas para fechar.',
              },
            ],
          },
        ],
      },
      {
        id: 'instalar',
        title: 'Instalar o app',
        keywords: ['celular', 'iphone', 'android', 'instalar', 'tela de início', 'pwa'],
        blocks: [
          {
            kind: 'steps',
            title: 'No iPhone:',
            steps: [
              { text: 'Abra o endereço do SyloCRM com **/m** no final, no **Safari**.' },
              { text: 'Toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.' },
              {
                text: 'Abra o SyloCRM pelo ícone novo e entre com o mesmo e-mail e senha do computador.',
              },
            ],
          },
          {
            kind: 'steps',
            title: 'No Android:',
            steps: [
              { text: 'Abra o endereço do SyloCRM com **/m** no final, no **Chrome**.' },
              {
                text: 'No menu do Chrome, toque em **Adicionar à tela inicial** (ou **Instalar app**).',
              },
              { text: 'Entre com o mesmo e-mail e senha do computador.' },
            ],
          },
        ],
      },
      {
        id: 'avisos',
        title: 'Ligar os avisos do celular',
        keywords: ['push', 'avisos', 'notificação no celular'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'No app, toque em **Ligar avisos** (o cartão aparece no início e na tela **Avisos**, que abre pelo sininho).',
              },
              { text: 'Aceite o pedido de permissão do celular.' },
              {
                text: 'Pronto: aparece **Avisos ligados neste celular**. Quais avisos chegam é o que você escolheu em **Configurações → Notificações** no computador.',
              },
            ],
          },
          {
            kind: 'warning',
            text: 'No iPhone, os avisos só funcionam com o app instalado na Tela de Início (iOS 16.4 ou mais novo).',
          },
        ],
      },
      {
        id: 'abas',
        title: 'O que tem no app',
        keywords: ['abas', 'hoje', 'painel', 'leads', 'oferta'],
        blocks: [
          {
            kind: 'list',
            title: 'As suas abas:',
            items: [
              {
                text: '**Hoje** — leads da fila esperando você, clientes que acabaram de abrir a proposta e as tarefas do dia.',
                audience: { roles: ['SELLER'], none: ['reports.read', 'network.read'] },
              },
              {
                text: '**Painel** — vendido contra a meta, conversão, o que precisa de atenção e os vendedores pelo valor vendido.',
                audience: { all: ['reports.read'], none: ['network.read'] },
              },
              {
                text: '**Hoje** — quantos clientes há em cada etapa do ADM e do Pós-venda, os mais parados do ADM e as tarefas do dia. Toque numa etapa para abrir a lista dela.',
                audience: { roles: ['BACKOFFICE'] },
              },
              {
                text: '**Rede** — o período (**Hoje**, **Semana**, **Mês**, **Mês anterior**), os números da rede, as **Representações** (toque numa para entrar nela) e os **Melhores vendedores da rede**.',
                audience: { all: ['network.read'] },
              },
              {
                text: '**Meus leads** — os seus leads do Comercial, com busca e filtro de etapa; o **+** cadastra um lead novo.',
                audience: NO_ASSIGN,
              },
              {
                text: '**Leads** — os leads de todos os funis, com filtro por funil e por vendedor.',
                audience: { all: ['lead.assign'], roles: ['MANAGER', 'ADMIN'] },
              },
              {
                text: '**Funis** — os clientes do ADM e do Pós-venda, com busca e filtro de etapa.',
                audience: BACKOFFICE,
              },
              {
                text: '**Tarefas** — atrasadas, hoje, amanhã, depois e a fila do setor.',
                audience: TASKS,
              },
              {
                text: '**Comissões** — a previsão da próxima sexta e a lista por cota.',
                audience: SELLS,
              },
              {
                text: '**Comissões** — as comissões da rede, com filtro por representação, vendedor e situação.',
                audience: NETWORK,
              },
              { text: '**Chat** — as suas conversas.', audience: TASKS },
              {
                text: '**Perfil** — foto, dados, senha, troca de organização e, no fim, os links para os **Termos de Uso** e a **Política de Privacidade**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'As notificações ficam no **sininho** no topo do início; a aba de início mostra um ponto quando há avisos não lidos.',
          },
          {
            kind: 'paragraph',
            audience: NETWORK_ADM,
            text: 'Os funis da rede (Comercial, ADM e Pós-venda) são só no computador.',
          },
          {
            kind: 'list',
            title: 'Na ficha do lead pelo celular:',
            audience: LEADS,
            items: [
              { text: '**Ligar** e **WhatsApp** com um toque.' },
              { text: '**Mudar etapa**, **Registrar** ligação ou visita feita e **Nova tarefa**.' },
              {
                text: 'Ficha de adesão com fotos dos documentos e, em cada cota, o **Prazo (meses)**, as **Parcelas** (na folha **Parcelas**) e a **Comissão (%)**.',
              },
              { text: 'Enviar o link da proposta por **Copiar link** ou **WhatsApp**.' },
              { text: '**Marcar como ganho** ou **Marcar como perdido**.', audience: EDIT_LEADS },
            ],
          },
          {
            kind: 'tip',
            text: 'O arrastar e soltar dos funis e o calendário de tarefas continuam no computador.',
          },
        ],
      },
      {
        id: 'fila-celular',
        title: 'Aceitar um lead da fila',
        audience: LEADS,
        keywords: ['fila', 'oferta', 'aceitar lead', 'recusar'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              {
                text: 'Quando a fila te oferece um lead, chega um aviso **Novo lead pra você na fila**.',
              },
              {
                text: 'Toque no aviso: aparecem o segmento, o crédito desejado e o tempo que falta.',
              },
              { text: 'Toque em **Aceitar lead** — ele passa a ser seu.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Se você não responder a tempo, o lead passa para o próximo vendedor da fila. No Android, dá para aceitar ou recusar direto no aviso.',
          },
        ],
      },
    ],
  },

  // ── Configurações ──────────────────────────────────────────────────────────
  {
    id: 'configuracoes',
    title: 'Configurações',
    summary: 'A sua conta e, para gestores, a equipe e a organização.',
    icon: 'settings',
    topics: [
      {
        id: 'minha-conta',
        title: 'Minha Conta',
        keywords: ['senha', 'trocar senha', 'tema', 'escuro', 'aparência', 'foto', 'perfil'],
        blocks: [
          {
            kind: 'steps',
            title: 'Trocar a senha:',
            steps: [
              { text: 'Vá em **Configurações → Segurança**.' },
              {
                text: 'Informe a senha atual e a nova (pelo menos 8 caracteres, diferente da atual).',
              },
              {
                text: 'Clique em **Alterar senha**. Os outros aparelhos conectados são desconectados.',
              },
            ],
          },
          {
            kind: 'tip',
            text: 'Em **Configurações → Preferências**, escolha a **Aparência** clara ou escura (vale para este navegador).',
          },
          {
            kind: 'steps',
            title: 'Trocar a foto e os seus dados:',
            steps: [
              { text: 'Abra o seu **Perfil** e clique em **Editar Perfil**.' },
              {
                text: 'Em **Foto de perfil**, clique em **Alterar foto** e escolha a imagem (JPG, PNG ou WEBP).',
              },
              {
                text: 'Na janela **Ajustar foto**, arraste a imagem para posicionar e use o **Zoom** para enquadrar o rosto. O recorte é sempre quadrado.',
              },
              {
                text: 'Clique em **Usar foto**. A foto já fica salva na hora (aparece **Foto de perfil atualizada!**). **Cancelar** desiste sem trocar nada.',
              },
              {
                text: 'Para ajustar nome, Instagram e cidade, edite os campos e clique em **Salvar alterações**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Para tirar a foto, use **Remover**, ao lado de **Alterar foto**. No celular: **Perfil** → **Foto de perfil** → **Escolher foto** (o mesmo recorte e **Usar foto**) ou **Remover foto**.',
          },
          {
            kind: 'paragraph',
            text: 'O e-mail não pode ser trocado por você — fale com o gestor da sua equipe.',
          },
        ],
      },
      {
        id: 'equipe',
        title: 'Equipe: adicionar e gerenciar pessoas',
        audience: { all: ['user.invite'], none: ['network.read'] },
        keywords: [
          'adicionar usuário',
          'convidar',
          'desativar',
          'reativar',
          'papel',
          'setor',
          'supervisor',
          'time',
        ],
        blocks: [
          {
            kind: 'steps',
            title: 'Adicionar uma pessoa:',
            steps: [
              { text: 'Vá em **Configurações → Equipe** e clique em **Adicionar usuário**.' },
              { text: 'Preencha **Nome**, **E-mail** e escolha a **Função**.' },
              {
                text: 'Clique em **Criar usuário**. Use **Copiar mensagem** e mande o acesso para a pessoa — a senha temporária só aparece uma vez e nenhum e-mail é enviado automaticamente.',
              },
            ],
          },
          {
            kind: 'paragraph',
            audience: { roles: ['ADMIN'] },
            text: 'Você pode adicionar Supervisores, Administrativos e Vendedores.',
          },
          {
            kind: 'paragraph',
            audience: { roles: ['MANAGER'] },
            text: 'Você pode adicionar Vendedores.',
          },
          {
            kind: 'steps',
            title: 'Desativar ou reativar:',
            audience: { all: ['user.remove'] },
            steps: [
              {
                text: 'Na linha da pessoa, clique em **Desativar** e confirme. Ela perde o acesso na hora; nada é apagado.',
              },
              { text: 'Para devolver o acesso, clique em **Reativar**.' },
            ],
          },
          {
            kind: 'list',
            title: 'Clicando na pessoa, você ajusta:',
            items: [
              {
                text: '**Papel** — Dono, Supervisor, Administrativo ou Vendedor. A organização nunca fica sem um Dono ativo.',
                audience: { all: ['team.role_update'] },
              },
              {
                text: '**Setores** — Vendas, ADM e Pós-venda. Quem está no setor recebe as tarefas da fila dele e acompanha o chat dos clientes que estão no ADM ou no Pós-venda.',
                audience: { all: ['team.role_update'] },
              },
              {
                text: '**Supervisor** (só para Vendedores) — monta o time de cada Supervisor, que passa a ver só os leads e tarefas do time.',
                audience: { all: ['team.role_update'] },
              },
              {
                text: '**Patente** (todos menos o Dono; o Supervisor define só a dos Vendedores). **Sem nível** deixa a pessoa sem anel e sem selo.',
                audience: { all: ['team.tier_update'] },
              },
              { text: '**Meta de vendas** em R$.', audience: { all: ['team.goal_update'] } },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Você só mexe em quem está abaixo de você: o Dono gerencia Supervisores, Administrativos e Vendedores; o Supervisor gerencia Vendedores.',
          },
        ],
      },
      {
        id: 'organizacao',
        title: 'Dados da organização, tipos de crédito, origens e tags',
        audience: OWNER_SETTINGS,
        keywords: [
          'organização',
          'cnpj',
          'logo',
          'cor',
          'white label',
          'segmento',
          'origem',
          'tags',
        ],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Organização**.' },
              {
                text: 'Em **Dados da empresa**, ajuste nome, CNPJ, telefone e site e clique em **Salvar organização**.',
              },
              {
                text: 'Em **Tipos de crédito**, **Origens de lead** e **Tags**, digite e clique em **Adicionar**; o × remove. São as opções que a equipe escolhe ao cadastrar um lead.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Logo e cor própria (**Alterar logo**, **Cor secundária**) só aparecem quando a organização tem White Label, que é ativado pela equipe da Sylo.',
          },
        ],
      },
      {
        id: 'funis',
        title: 'Funis e etapas',
        audience: OWNER_SETTINGS,
        keywords: ['funil', 'etapas', 'estágios', 'novo funil', 'desligar', 'ligar', 'renomear'],
        blocks: [
          {
            kind: 'steps',
            title: 'Editar um funil:',
            steps: [
              { text: 'Em **Configurações → Organização**, desça até **Funis**.' },
              {
                text: 'Clique em **Editar** no funil — vale para todos, inclusive o ADM e o Pós-venda.',
              },
              {
                text: 'Mude o nome do funil (o Comercial tem nome fixo), arraste para reordenar as etapas, renomeie, escolha a cor, use **Adicionar Estágio** ou o × para remover (só etapas sem leads).',
              },
              { text: 'Clique em **Salvar**.' },
            ],
          },
          {
            kind: 'warning',
            text: 'O checklist do ADM e do Pós-venda move o cartão pelo **nome** da etapa (no ADM: **Enviado** e **Efetivado**; no Pós-venda: **Aguardando 1º boleto**, **Em dia**, **Atrasado** e **Contemplado**). Se você renomear ou remover essas etapas, nada quebra, mas o cartão deixa de andar sozinho — e, sem **Atrasado**, o painel deixa de contar a inadimplência.',
          },
          {
            kind: 'steps',
            title: 'Desligar ou ligar o ADM ou o Pós-venda:',
            steps: [
              { text: 'Na linha do funil, clique em **Desligar**.' },
              {
                text: 'O funil some do menu de todos, a aba mostra o aviso de funil desligado e não dá para criar lead nele. Os cartões ficam guardados.',
              },
              { text: 'Para voltar, clique em **Ligar**. Os cartões reaparecem como estavam.' },
            ],
          },
          {
            kind: 'list',
            title: 'Com um funil desligado, o Ganho pula ele:',
            items: [
              {
                text: 'ADM desligado: o Ganho no Comercial manda o cliente direto para o Pós-venda.',
              },
              { text: 'ADM e Pós-venda desligados: o Ganho não cria cópia em lugar nenhum.' },
              { text: 'As comissões continuam nascendo na venda, como sempre.' },
            ],
          },
          {
            kind: 'steps',
            title: 'Criar outro funil de vendas:',
            steps: [
              { text: 'Clique em **+ Novo Funil**, dê um nome e clique em **Criar funil**.' },
              { text: 'Monte as etapas e salve.' },
            ],
          },
          {
            kind: 'paragraph',
            text: 'O funil Comercial não pode ser renomeado, desligado nem excluído. O ADM e o Pós-venda podem ser desligados, mas não excluídos.',
          },
        ],
      },
      {
        id: 'administradoras',
        title: 'Administradoras',
        audience: OWNER_SETTINGS,
        keywords: [
          'administradora',
          'porto',
          'embracon',
          'e-mail da administradora',
          'cópia',
          'cc',
          'e-mails da equipe',
        ],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Administradoras**.' },
              {
                text: 'Preencha o nome da **Administradora** e os **E-mail(s)** (separe vários por vírgula) e clique em **Cadastrar**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'As administradoras cadastradas aparecem como sugestão na ficha de adesão e são o destino do envio da ficha.',
          },
          {
            kind: 'steps',
            title: 'Mandar cópia das fichas para a equipe:',
            steps: [
              {
                text: 'Na mesma tela, no cartão **E-mails da equipe em cópia**, preencha até 10 e-mails (separe por vírgula).',
              },
              { text: 'Clique em **Salvar**.' },
              {
                text: 'A partir daí, toda ficha enviada para a administradora vai em cópia para esses e-mails, além de quem enviou. Deixe vazio para só quem enviou receber a cópia.',
              },
            ],
          },
        ],
      },
      {
        id: 'fila',
        title: 'Fila de Leads (rodízio)',
        audience: { all: ['lead_queue.manage'] },
        keywords: ['fila', 'rodízio', 'distribuição automática', 'tempo pra aceitar'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Fila de Leads**.' },
              { text: 'Ligue **Distribuir leads pela fila**.' },
              { text: 'Defina o **Tempo pra aceitar (minutos)**, de 1 a 120.' },
              { text: 'Em **Quem participa da fila**, marque as pessoas.' },
              { text: 'Clique em **Salvar fila**.' },
            ],
          },
          {
            kind: 'list',
            title: 'Como funciona:',
            items: [
              {
                text: 'Só entram na fila os leads que chegam pela integração **sem** responsável.',
              },
              { text: 'O lead é oferecido ao próximo da fila; quem recebe vai para o fim.' },
              { text: 'Se a pessoa não aceitar a tempo, o lead passa para a seguinte.' },
              { text: 'Com a fila desligada, esses leads só avisam o Dono e os Supervisores.' },
            ],
          },
        ],
      },
      {
        id: 'integracoes',
        title: 'Integrações (chave de API e webhook)',
        audience: { all: ['integration.manage'] },
        keywords: ['api', 'chave de API', 'webhook', 'landing page', 'rd station', 'zapier'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Integrações**.' },
              { text: 'Dê um **Nome da chave** (ex.: Landing page) e clique em **Gerar chave**.' },
              {
                text: 'Clique em **Copiar chave** e guarde num lugar seguro — ela só aparece uma vez.',
              },
              {
                text: 'Passe a chave para quem vai ligar o site ou a ferramenta; as instruções técnicas estão em **Webhook de criação de leads**, na mesma tela.',
              },
            ],
          },
          {
            kind: 'warning',
            text: 'A chave cria leads em nome da organização inteira. Se ela vazar, clique em **Revogar** e gere outra.',
          },
        ],
      },
      {
        id: 'atividade',
        title: 'Atividade (o que aconteceu)',
        audience: { all: ['activity.read'] },
        keywords: ['log', 'auditoria', 'histórico da organização'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Atividade**.' },
              {
                text: 'Filtre por **Leads**, **Tarefas**, **Funis**, **Equipe** ou **Organização** e role a lista, agrupada por dia. **Carregar mais** traz os mais antigos.',
              },
            ],
          },
        ],
      },
    ],
  },

  // ── Rede (Master e Diretoria) ──────────────────────────────────────────────
  {
    id: 'rede',
    title: 'Visão da rede (Master e Diretoria)',
    summary: 'Acompanhe as Representações da rede e, se você é ADM, trabalhe os funis delas.',
    icon: 'network',
    audience: NETWORK,
    topics: [
      {
        id: 'visao-master',
        title: 'Acompanhar a rede',
        keywords: [
          'master',
          'diretoria',
          'representações',
          'comparativo',
          'rede',
          'filtro',
          'visão do master',
          'visão da diretoria',
        ],
        blocks: [
          {
            kind: 'paragraph',
            text: 'O seu **Início** é a **Visão do Master** ou a **Visão da Diretoria**: os números de toda a rede.',
          },
          {
            kind: 'steps',
            steps: [
              {
                text: 'Escolha o período: **Hoje**, **Esta semana**, **Este mês**, **Mês anterior** ou **Personalizado**.',
              },
              {
                text: 'Na Diretoria, escolha um Master no filtro (**Todos os Masters** mostra a rede inteira).',
                audience: { organizationTypes: ['INCORPORADORA'] },
              },
              {
                text: 'Para ver uma Representação só, escolha-a no filtro (**Todas as representações** volta ao geral). Os filtros só aparecem quando há mais de uma opção.',
              },
              {
                text: 'Leia os cartões: **Vendas da rede** (com a meta e a projeção), **Novos leads**, **Taxa de conversão**, **Quantidade de vendas** e **Ticket médio**.',
              },
              {
                text: 'Em **Saúde da rede**, veja o que precisa de atenção agora: **Leads em aberto**, **Parados +7 dias**, **ADM parados** (há mais de 2 dias na mesma etapa) e **Cotas atrasadas** no pós-venda.',
              },
              {
                text: 'Em **Comparativo das representações**, compare vendas, meta, ticket, conversão e pendências. Clique numa Representação para entrar nela.',
              },
              {
                text: 'Em **Ranking de vendedores da rede**, veja os melhores vendedores de todas as Representações pelo valor vendido.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'Ao entrar numa Representação pelo comparativo (ou pela troca de organização no topo do menu), você fica nela com acesso de **Dono**: vê e opera tudo lá. Para voltar, troque de organização no topo do menu.',
          },
          {
            kind: 'tip',
            text: 'No celular, a aba **Rede** traz os mesmos números, sem os filtros de Master e de Representação.',
          },
        ],
      },
      {
        id: 'funis-rede',
        title: 'Trabalhar os funis da rede',
        audience: NETWORK_ADM,
        keywords: [
          'adm do master',
          'adm da diretoria',
          'dono da diretoria',
          'diretor',
          'comercial da rede',
          'adm da rede',
          'pós-venda da rede',
          'kanban',
          'lista',
        ],
        blocks: [
          {
            kind: 'paragraph',
            text: 'No menu, **Comercial**, **ADM** e **Pós-venda** abrem os funis de todas as Representações juntos (**Comercial da rede**, **ADM da rede** e **Pós-venda da rede**). Cada card mostra de qual Representação ele é — e, na Diretoria, também de qual Master.',
          },
          {
            kind: 'steps',
            steps: [
              {
                text: 'Use **Representação** para ver só uma (ou **Todas**) e **Buscar por nome ou telefone...** para achar um cliente. Na Diretoria há também o filtro **Master**: escolhido um Master, a lista de Representações mostra só as dele.',
              },
              {
                text: 'Escolha a situação: **Em aberto** (o padrão), **Ganho**, **Perdido** ou **Todos**.',
              },
              {
                text: 'Troque entre **Kanban** (colunas por etapa, com a quantidade e o valor) e **Lista** (cliente, Representação, etapa, telefone, valor, dias na etapa e situação; na Diretoria, também o Master).',
              },
              {
                text: 'Para mudar a etapa, arraste o card para outra coluna — ou abra o card e mude lá dentro.',
              },
              {
                text: 'Clique num card (ou numa linha da lista) para abrir a ficha completa do cliente, como o Dono daquela Representação.',
              },
            ],
          },
          {
            kind: 'warning',
            text: 'Se a Representação do card não tiver a etapa para onde você arrastou, aparece o aviso **não tem essa etapa nesse funil** e o card não sai do lugar.',
          },
          {
            kind: 'paragraph',
            text: 'Tudo o que você faz fica no histórico do lead com o seu nome. Quem é ADM do Master ou da Diretoria recebe o aviso **Novo card no ADM** quando um card chega no ADM de qualquer Representação.',
          },
        ],
      },
      {
        id: 'equipe-rede',
        title: 'A equipe do Master ou da Diretoria',
        audience: NETWORK_OWNER,
        keywords: ['equipe', 'adicionar usuário', 'desativar', 'reativar', 'adm do master'],
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Vá em **Configurações → Equipe**.' },
              {
                text: 'Clique em **Adicionar usuário** e escolha a função: **ADM do Master** / **ADM da Diretoria** (trabalha o ADM de todas as Representações da rede) ou **Acompanha a rede** (vê os painéis e as comissões, sem operar).',
              },
              {
                text: 'Para tirar o acesso de alguém, use **Desativar**; para devolver, **Reativar**.',
              },
            ],
          },
          {
            kind: 'paragraph',
            text: 'No Master e na Diretoria não há patente nem meta de vendas: a tabela mostra só o usuário, a função e a situação.',
          },
        ],
      },
    ],
  },

  // ── Administração (super admin) ────────────────────────────────────────────
  {
    id: 'administracao',
    title: 'Administração da plataforma',
    summary: 'Só para a equipe da Sylo: organizações, usuários e White Label.',
    icon: 'admin',
    audience: { platformAdmin: true },
    topics: [
      {
        id: 'organizacoes',
        title: 'Organizações e usuários',
        keywords: [
          'super admin',
          'nova organização',
          'white label',
          'arquivar',
          'diretoria',
          'master',
        ],
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'Aba **Representações**: **Nova organização** cria uma **Representação**, um **Master** ou uma **Diretoria** (as credenciais aparecem uma vez). Ao criar uma Representação, escolha o Master dela; ao criar um Master, a Diretoria dele (ou **Sem Diretoria**).',
              },
              { text: 'Aba **Usuários**: **Novo Usuário** e **Apagar**.' },
              {
                text: 'No detalhe da organização: ícone, nome, ligação a um Master, a chave **White Label** e **Arquivar** / **Restaurar** (arquivada, ninguém entra e o webhook para; os dados ficam guardados).',
              },
              {
                text: 'No detalhe de um Master, o campo **Diretoria** liga o Master a uma Diretoria. No detalhe de uma Diretoria aparecem os **Masters ligados**.',
              },
              {
                text: 'Dentro de um Master ou de uma Diretoria, você também gerencia a equipe deles em **Configurações → Equipe**.',
              },
            ],
          },
        ],
      },
    ],
  },

  // ── Perguntas frequentes ───────────────────────────────────────────────────
  {
    id: 'faq',
    title: 'Perguntas frequentes',
    summary: 'Dúvidas rápidas do dia a dia.',
    icon: 'faq',
    topics: [
      {
        id: 'nao-vejo-lead',
        title: 'Não estou vendo um lead que deveria ver',
        audience: SALES_FUNNELS,
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'Confira o filtro de situação: o padrão **Em Aberto** esconde ganhos e perdidos.',
              },
              { text: 'Use a busca por nome ou telefone — ela procura em todos os funis.' },
              {
                text: 'Você só vê os leads em que é o responsável. Se o lead é de outra pessoa, peça ao gestor.',
                audience: SELLER,
              },
            ],
          },
        ],
      },
      {
        id: 'sem-botao-ganho',
        title: 'O botão Marcar como Ganho não aparece',
        audience: EDIT_LEADS,
        blocks: [
          {
            kind: 'paragraph',
            text: 'Ele só aparece quando o lead está na **última etapa** do funil. No ADM, todos os itens do checklist precisam estar marcados.',
          },
          {
            kind: 'paragraph',
            text: 'Se o Ganho for recusado por campo faltando, confira o **Checklist da adesão**: cada cota precisa, entre outros, do **Prazo (meses)** e das **Parcelas** preenchidos.',
          },
        ],
      },
      {
        id: 'nao-move-adm',
        title: 'Não consigo mover o cartão no ADM',
        audience: SELLER,
        blocks: [
          {
            kind: 'paragraph',
            text: 'No ADM quem move os cartões é o Administrativo. Você acompanha, comenta, completa a ficha e anexa documentos.',
          },
        ],
      },
      {
        id: 'perdi-por-engano',
        title: 'Marquei um lead como perdido por engano',
        audience: EDIT_LEADS,
        blocks: [
          {
            kind: 'paragraph',
            audience: { none: ['lead.manage_lost'] },
            text: 'Peça ao Dono ou ao Supervisor para reabrir o lead.',
          },
          {
            kind: 'paragraph',
            audience: { all: ['lead.manage_lost'] },
            text: 'Escolha o filtro **Perdido**, abra o lead e clique em **Reabrir Lead**.',
          },
        ],
      },
      {
        id: 'comissao-sem-valor',
        title: 'Minha comissão aparece como "Falta o %"',
        audience: { roles: ['SELLER'] },
        blocks: [
          {
            kind: 'paragraph',
            text: 'O percentual da cota não foi preenchido. Abra a ficha do lead, aba **Adesão**, preencha **Comissão (%)** na cota e clique em **Salvar ficha**.',
          },
        ],
      },
      {
        id: 'sem-avisos',
        title: 'Não recebo os avisos',
        blocks: [
          {
            kind: 'list',
            items: [
              {
                text: 'Em **Configurações → Notificações**, veja se o navegador permitiu e se o tipo de aviso está ligado.',
              },
              { text: 'No computador, o SyloCRM precisa estar aberto em alguma aba.' },
              {
                text: 'No iPhone, o app precisa estar instalado na Tela de Início e com os avisos ligados.',
              },
            ],
          },
        ],
      },
      {
        id: 'mudar-papel',
        title: 'Como mudo o meu papel ou o meu e-mail?',
        audience: { none: ['team.role_update'] },
        blocks: [
          {
            kind: 'paragraph',
            text: 'Isso é feito pelo Dono da sua organização, em **Configurações → Equipe**. Fale com ele.',
          },
        ],
      },
    ],
  },
]
