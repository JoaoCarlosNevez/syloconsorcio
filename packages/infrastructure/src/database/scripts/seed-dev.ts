// Dados FICTÍCIOS pro banco de DEV (pnpm db:seed-dev). Nunca roda em produção:
// exige --target=dev, e o apps/api/.env precisa declarar SYLO_ENV=development.
//
// Cada parte só roda se os dados dela ainda não existem — rodar de novo
// completa o que falta sem duplicar:
//   1. Base: Super Admin, Representação "Sylo Dev" (Comercial, ADM e
//      Pós-venda), Dono, Supervisor, Administrativo, 3 Vendedores, 30 leads.
//   2. Equipe: patentes, supervisor dos vendedores, metas, perfil e dados da
//      organização (sempre reaplicado; o histórico disso só entra uma vez).
//   3. Administradoras.
//   4. Vendas: leads novos com a jornada inteira pelos casos de uso — etapas,
//      comentários, simulações (algumas compartilhadas e vistas), tarefas,
//      ficha de adesão com documentos, Ganho (ADM → Pós-venda), checklist,
//      parcelas pagas/atrasadas, perdidos, reatribuições, comissões — e a
//      atividade do dia a dia que alimenta ofensiva, XP e rankings.
//   5. Fichas das cotas que já estavam no ADM/Pós-venda sem ficha.
//   6. Chat (conversas de clientes e diretas), fila de leads, notificações.
//   7. Uma segunda rede: Master "Sylo Master Dev" com a Representação
//      "Sylo Dev Sul" (Dono e 2 vendedores próprios).
//
// As datas ficam espalhadas nos últimos ~60 dias e nos próximos ~14: cada
// passo roda "no presente" e depois é levado pra data dele (travel()).
// Todas as senhas: 123456. Equipe @dev.sylocrm.com.br; clientes @exemplo.com.

import {
  AnswerInstallmentPaymentUseCase,
  ChatUseCases,
  CreateLeadCommentUseCase,
  CreateLeadProposalUseCase,
  CreatePlatformUserUseCase,
  CreateRepresentationUseCase,
  CreateTaskUseCase,
  type FunnelRecord,
  GeneratePostSalePaymentTasksUseCase,
  type LeadRecord,
  type MembershipContext,
  type OrganizationRecord,
  SaveLeadAdhesionUseCase,
  ToggleLeadChecklistItemUseCase,
  UpdateLeadQueueSettingsUseCase,
  UpdateLeadUseCase,
  UpdateTaskUseCase,
  UpdateTeamMemberSalesGoalUseCase,
  UpdateTeamMemberSupervisorUseCase,
  UpdateTeamMemberTierUseCase,
  UploadAdhesionDocumentUseCase,
} from '@sylocrm/application'
import {
  DataScope,
  type MemberSector,
  type MemberTier,
  OrganizationType,
  Role,
} from '@sylocrm/domain'
import { and, asc, count, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { SupabaseAuthAdapter } from '../../auth/supabase-auth.adapter'
import { SupabaseStorageAdapter } from '../../storage/supabase-storage.adapter'
import { type Database, createDatabase } from '../client'
import { DrizzleActivityLogRepository } from '../repositories/drizzle-activity-log.repository'
import { DrizzleAdministratorRepository } from '../repositories/drizzle-administrator.repository'
import { DrizzleChatRepository } from '../repositories/drizzle-chat.repository'
import { DrizzleCommissionRepository } from '../repositories/drizzle-commission.repository'
import { DrizzleFunnelRepository } from '../repositories/drizzle-funnel.repository'
import { DrizzleLeadAdhesionRepository } from '../repositories/drizzle-lead-adhesion.repository'
import { DrizzleLeadChecklistRepository } from '../repositories/drizzle-lead-checklist.repository'
import { DrizzleLeadProposalRepository } from '../repositories/drizzle-lead-proposal.repository'
import { DrizzleLeadQueueRepository } from '../repositories/drizzle-lead-queue.repository'
import { DrizzleLeadRepository } from '../repositories/drizzle-lead.repository'
import { DrizzleMembershipRepository } from '../repositories/drizzle-membership.repository'
import { DrizzleNotificationRepository } from '../repositories/drizzle-notification.repository'
import { DrizzleOrganizationRepository } from '../repositories/drizzle-organization.repository'
import { DrizzlePostSalePaymentRepository } from '../repositories/drizzle-post-sale-payment.repository'
import { DrizzleTaskRepository } from '../repositories/drizzle-task.repository'
import { DrizzleUserRepository } from '../repositories/drizzle-user.repository'
import {
  activityLog,
  chatConversations,
  commissions,
  leadAdhesions,
  leadComments,
  leadOffers,
  leadQueueMembers,
  leads,
  notifications,
  organizations,
  tasks,
  uplineCommissions,
  users,
} from '../schema'
import { loadDbTarget } from './db-target'

const PASSWORD = '123456'
const ORG_NAME = 'Sylo Dev'
const MASTER_NAME = 'Sylo Master Dev'
const SOUTH_NAME = 'Sylo Dev Sul'
const DOMAIN = 'dev.sylocrm.com.br'

const FIRST_NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Hugo']
const LAST_NAMES = ['Souza', 'Lima', 'Pereira', 'Almeida', 'Costa', 'Rocha', 'Martins', 'Nunes']
const SEGMENTS = ['Imóvel', 'Automóvel', 'Moto', 'Serviços']
const SOURCES = ['Instagram', 'Indicação', 'Site', 'Evento']
const TASK_TYPES = ['Ligação', 'Reunião', 'Visita', 'Follow-up']

// Nomes dos clientes fictícios das vendas (leads novos).
const CLIENT_FIRST = [
  'Mariana',
  'Rafael',
  'Juliana',
  'Thiago',
  'Patrícia',
  'Leonardo',
  'Camila',
  'Gustavo',
  'Fernanda',
  'Rodrigo',
  'Aline',
  'Marcelo',
  'Beatriz',
  'Felipe',
  'Larissa',
  'Eduardo',
  'Renata',
  'Vinícius',
  'Tatiane',
  'André',
  'Priscila',
  'Lucas',
  'Débora',
  'Ricardo',
  'Vanessa',
  'Paulo',
  'Simone',
  'Henrique',
  'Cristiane',
  'Otávio',
]
const CLIENT_LAST = [
  'Oliveira',
  'Santos',
  'Ferreira',
  'Rodrigues',
  'Carvalho',
  'Gomes',
  'Ribeiro',
  'Barbosa',
  'Araújo',
  'Cardoso',
  'Teixeira',
  'Moreira',
  'Mendes',
  'Freitas',
  'Vieira',
  'Monteiro',
]
const PROFESSIONS = [
  'Engenheira civil',
  'Professor',
  'Médica',
  'Empresário',
  'Analista de sistemas',
  'Advogada',
  'Motorista de aplicativo',
  'Enfermeira',
  'Comerciante',
  'Contador',
]
const MARITAL = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)']
const SPOUSES = ['Roberta Silva', 'Carlos Eduardo', 'Luciana Prado', 'Marcos Paulo', 'Sandra Reis']
const CITIES = [
  'São Paulo/SP',
  'Campinas/SP',
  'Belo Horizonte/MG',
  'Curitiba/PR',
  'Rio de Janeiro/RJ',
  'Goiânia/GO',
]
const STREETS = [
  'Rua das Palmeiras',
  'Av. Brasil',
  'Rua São Bento',
  'Rua Augusta',
  'Av. Paulista',
  'Rua XV de Novembro',
]
const DDDS = ['11', '19', '21', '31', '41', '62']
const ADMINISTRATORS = [
  { name: 'Porto Seguro Consórcio', emails: ['cadastro.porto@exemplo.com'] },
  {
    name: 'Embracon',
    emails: ['adesao.embracon@exemplo.com', 'operacional.embracon@exemplo.com'],
  },
  { name: 'Rodobens', emails: ['cadastro.rodobens@exemplo.com'] },
  { name: 'Canopus', emails: ['vendas.canopus@exemplo.com'] },
  { name: 'Âncora Consórcios', emails: ['ficha.ancora@exemplo.com'] },
]
const COMMENTS = [
  'Cliente pediu pra retornar depois das 18h.',
  'Mandei a simulação no WhatsApp, ficou de ver com a esposa.',
  'Quer usar o FGTS no lance, expliquei as regras.',
  'Comparando com financiamento — mostrei a economia nos juros.',
  'Já tem carta de outra administradora, quer uma segunda cota.',
  'Perguntou sobre lance embutido. Expliquei.',
  'Reunião remarcada pra semana que vem.',
  'Cliente muito interessado, pediu proposta com parcela menor.',
  'Indicou dois amigos, cadastrar depois.',
  'Ligação sem resposta, deixei mensagem.',
  'Visita feita no escritório, levou os folhetos.',
  'Pediu pra incluir o seguro prestamista na simulação.',
]
// Motivos da lista padrão da organização (organizations.lost_reasons) + um
// "Outro" com texto livre — o UpdateLeadUseCase recusa motivo fora da lista.
const LOST_REASONS: { lostReason: string; lostReasonOther?: string }[] = [
  { lostReason: 'Preço' },
  { lostReason: 'Escolheu concorrente' },
  { lostReason: 'Sem retorno' },
  { lostReason: 'Outro', lostReasonOther: 'Preferiu financiamento' },
  { lostReason: 'Sem crédito aprovado' },
]
const CHAT_LINES = [
  'Oi pessoal, a ficha do cliente está completa e os documentos estão anexados.',
  'Recebido! Confiro hoje e já digito na administradora.',
  'Perfeito, obrigado! Qualquer pendência me chama aqui.',
]

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const BRASILIA_OFFSET = 3 * HOUR
const NOW = new Date()

// ── Utilidades ──────────────────────────────────────────────────────────────

/** Pseudo-aleatório determinístico (mulberry32): o mesmo seed gera os mesmos dados. */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const random = makeRandom(20261210)

function pick<T>(list: readonly T[], index?: number): T {
  if (list.length === 0) throw new Error('pick() numa lista vazia')
  const i = index === undefined ? Math.floor(random() * list.length) : index % list.length
  return list[i] as T
}

function between(min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1))
}

/** `daysAgo` dias atrás (negativo = no futuro), na hora de Brasília dada. */
function at(daysAgo: number, hour: number, minute = 0): Date {
  const brasilia = new Date(NOW.getTime() - BRASILIA_OFFSET)
  return new Date(
    Date.UTC(
      brasilia.getUTCFullYear(),
      brasilia.getUTCMonth(),
      brasilia.getUTCDate() - daysAgo,
      hour + 3,
      minute,
    ),
  )
}

function isWeekday(date: Date): boolean {
  const day = new Date(date.getTime() - BRASILIA_OFFSET).getUTCDay()
  return day !== 0 && day !== 6
}

/** Primeira sexta depois do dia (Brasília) — mesma regra da previsão de comissão. */
function expectedPayDate(wonAt: Date): string {
  const shifted = new Date(wonAt.getTime() - BRASILIA_OFFSET)
  const day = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
  const weekday = new Date(day).getUTCDay()
  const ahead = (5 - weekday + 7) % 7 || 7
  return new Date(day + ahead * DAY).toISOString().slice(0, 10)
}

/** PDF mínimo (uma página com uma linha de texto ASCII) pros anexos da ficha. */
function tinyPdf(text: string): Buffer {
  const safe = text.replace(/[^\x20-\x7e]/g, '')
  const stream = `BT /F1 14 Tf 72 760 Td (${safe}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  for (const [index, object] of objects.entries()) {
    offsets.push(body.length)
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

async function setPassword(supabaseUrl: string, serviceKey: string, userId: string) {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
    method: 'PUT',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: PASSWORD }),
  })
  if (!response.ok) throw new Error(`Senha do usuário ${userId}: ${await response.text()}`)
}

// ── Contexto ────────────────────────────────────────────────────────────────

interface Person {
  id: string
  name: string
  email: string
  role: Role
}

interface World {
  org: OrganizationRecord
  owner: Person
  supervisor: Person | null
  adm: Person | null
  sellers: Person[]
  commercial: FunnelRecord
  backoffice: FunnelRecord
  postSale: FunnelRecord
}

type Services = ReturnType<typeof buildServices>

function buildServices(database: Database, supabaseUrl: string, supabaseServiceKey: string) {
  const auth = new SupabaseAuthAdapter({ supabaseUrl, supabaseServiceKey })
  const storage = new SupabaseStorageAdapter({ supabaseUrl, supabaseServiceKey })
  const users = new DrizzleUserRepository(database)
  const organizations = new DrizzleOrganizationRepository(database)
  const memberships = new DrizzleMembershipRepository(database)
  const funnels = new DrizzleFunnelRepository(database)
  const leadRepo = new DrizzleLeadRepository(database)
  const taskRepo = new DrizzleTaskRepository(database)
  const activity = new DrizzleActivityLogRepository(database)
  const adhesions = new DrizzleLeadAdhesionRepository(database)
  const checklist = new DrizzleLeadChecklistRepository(database)
  const commissionRepo = new DrizzleCommissionRepository(database)
  const proposals = new DrizzleLeadProposalRepository(database)
  const notificationRepo = new DrizzleNotificationRepository(database)
  const chatRepo = new DrizzleChatRepository(database)
  const queue = new DrizzleLeadQueueRepository(database)
  const payments = new DrizzlePostSalePaymentRepository(database)
  const administratorRepo = new DrizzleAdministratorRepository(database)

  const updateLead = new UpdateLeadUseCase(
    leadRepo,
    organizations,
    funnels,
    activity,
    { leadAdhesionRepository: adhesions, storage },
    checklist,
    commissionRepo,
  )
  const toggleChecklist = new ToggleLeadChecklistItemUseCase(
    leadRepo,
    organizations,
    funnels,
    checklist,
    updateLead,
    activity,
  )
  const createTask = new CreateTaskUseCase(
    taskRepo,
    leadRepo,
    organizations,
    activity,
    notificationRepo,
    memberships,
  )
  return {
    database,
    auth,
    storage,
    users,
    organizations,
    memberships,
    funnels,
    leadRepo,
    activity,
    adhesions,
    commissionRepo,
    proposals,
    notificationRepo,
    queue,
    payments,
    administratorRepo,
    updateLead,
    toggleChecklist,
    createTask,
    updateTask: new UpdateTaskUseCase(
      taskRepo,
      organizations,
      activity,
      notificationRepo,
      leadRepo,
    ),
    createComment: new CreateLeadCommentUseCase(leadRepo, organizations, activity),
    createProposal: new CreateLeadProposalUseCase(leadRepo, organizations, proposals, activity),
    saveAdhesion: new SaveLeadAdhesionUseCase(
      leadRepo,
      organizations,
      memberships,
      adhesions,
      activity,
      commissionRepo,
    ),
    uploadDocument: new UploadAdhesionDocumentUseCase(
      leadRepo,
      organizations,
      adhesions,
      storage,
      activity,
    ),
    answerPayment: new AnswerInstallmentPaymentUseCase(
      leadRepo,
      organizations,
      funnels,
      payments,
      checklist,
      toggleChecklist,
      updateLead,
      activity,
    ),
    chat: new ChatUseCases(
      chatRepo,
      leadRepo,
      organizations,
      memberships,
      createTask,
      notificationRepo,
    ),
    tier: new UpdateTeamMemberTierUseCase(memberships, activity),
    goal: new UpdateTeamMemberSalesGoalUseCase(memberships, activity),
    supervisorLink: new UpdateTeamMemberSupervisorUseCase(memberships, activity),
    queueSettings: new UpdateLeadQueueSettingsUseCase(queue, memberships),
  }
}

function membershipOf(world: World, person: Person): MembershipContext {
  return {
    organizationId: world.org.id,
    organizationType: world.org.type,
    organizationName: world.org.name,
    organizationIconUrl: null,
    organizationSecondaryColor: null,
    role: person.role,
    tier: null,
    sectors: [],
    dataScope: person.role === Role.SELLER ? DataScope.OWN : DataScope.REPRESENTATION,
    permissions: [],
  }
}

// ── Viagem no tempo ─────────────────────────────────────────────────────────
//
// Os casos de uso gravam tudo com a hora atual. travel() roda um passo e leva
// tudo o que ele gravou (linhas com carimbo >= o início do passo) pra data
// `when` — numa instrução só. O passo anterior já foi levado pro passado,
// então só o passo atual cai na janela. Funciona porque o seed é o único a
// escrever no banco de dev enquanto roda.

const TIMESTAMPS: readonly { table: string; columns: readonly string[] }[] = [
  { table: 'activity_log', columns: ['created_at'] },
  {
    table: 'leads',
    columns: ['created_at', 'updated_at', 'stage_changed_at', 'won_at', 'lost_at'],
  },
  { table: 'lead_assignment_history', columns: ['changed_at'] },
  { table: 'lead_comments', columns: ['created_at'] },
  { table: 'lead_proposals', columns: ['created_at'] },
  { table: 'lead_checklist_items', columns: ['checked_at'] },
  { table: 'lead_adhesions', columns: ['created_at', 'updated_at'] },
  { table: 'lead_adhesion_documents', columns: ['created_at'] },
  { table: 'tasks', columns: ['created_at', 'updated_at', 'completed_at'] },
  { table: 'chat_conversations', columns: ['created_at', 'last_message_at'] },
  { table: 'chat_participants', columns: ['created_at', 'last_read_at', 'archived_at'] },
  { table: 'chat_messages', columns: ['created_at'] },
]
const COMMISSION_TABLES = ['commissions', 'upline_commissions'] as const
const COMMISSION_COLUMNS = ['won_at', 'created_at', 'updated_at', 'confirmed_at', 'paid_at']

class TimeMachine {
  constructor(
    private readonly database: Database,
    /** Relógio do banco − relógio local (ms). */
    private readonly skewMs: number,
  ) {}

  async travel<T>(when: Date, step: () => Promise<T>): Promise<T> {
    // Antes de qualquer carimbo do passo, seja do relógio local (repos que
    // usam new Date()) ou do banco (defaultNow()).
    const marker = new Date(Date.now() + Math.min(0, this.skewMs) - 2000).toISOString()
    const result = await step()
    // Nunca no futuro nem colado no "agora" (pra não cair na janela do próximo passo).
    const target = new Date(Math.min(when.getTime(), Date.now() - 5 * MINUTE))
    const a = target.toISOString()
    const shift = (column: string) =>
      sql`${sql.identifier(column)} = CASE WHEN ${sql.identifier(column)} >= ${marker}::timestamptz THEN ${a}::timestamptz ELSE ${sql.identifier(column)} END`
    const touched = (columns: readonly string[]) =>
      sql.join(
        columns.map((column) => sql`${sql.identifier(column)} >= ${marker}::timestamptz`),
        sql` OR `,
      )
    const updates = TIMESTAMPS.map(
      ({ table, columns }) =>
        sql`UPDATE ${sql.identifier(table)} SET ${sql.join(columns.map(shift), sql`, `)} WHERE ${touched(columns)} RETURNING 1`,
    )
    for (const table of COMMISSION_TABLES) {
      updates.push(
        sql`UPDATE ${sql.identifier(table)} SET ${sql.join(COMMISSION_COLUMNS.map(shift), sql`, `)}, expected_pay_date = CASE WHEN won_at >= ${marker}::timestamptz THEN ${expectedPayDate(target)}::date ELSE expected_pay_date END WHERE ${touched(COMMISSION_COLUMNS)} RETURNING 1`,
      )
    }
    // Notificação semeada já sai como "entregue" pro worker de push não pegar.
    updates.push(
      sql`UPDATE notifications SET ${shift('created_at')}, ${shift('read_at')}, pushed_at = CASE WHEN created_at >= ${marker}::timestamptz THEN ${a}::timestamptz ELSE pushed_at END WHERE ${touched(['created_at', 'read_at'])} RETURNING 1`,
    )
    const ctes = updates.map((update, index) => sql`${sql.identifier(`t${index}`)} AS (${update})`)
    await this.database.execute(sql`WITH ${sql.join(ctes, sql`, `)} SELECT 1`)
    return result
  }
}

// ── 1. Base ─────────────────────────────────────────────────────────────────

async function seedBase(services: Services, supabaseUrl: string, serviceKey: string) {
  const { auth, users, organizations, memberships, funnels, leadRepo } = services
  const database = services.database
  const taskRepo = new DrizzleTaskRepository(database)

  // Super Admin
  const admin = await auth.createUser({ email: `admin@${DOMAIN}`, password: PASSWORD })
  await users.upsert({ id: admin.id, email: admin.email, name: 'Super Admin Dev' })
  await database.execute(sql`UPDATE users SET is_platform_admin = true WHERE id = ${admin.id}`)

  // Representação + Dono (com os três funis do sistema)
  const created = await new CreateRepresentationUseCase(
    auth,
    users,
    organizations,
    memberships,
    funnels,
  ).execute({ organizationName: ORG_NAME, owner: { name: 'Dono Dev', email: `dono@${DOMAIN}` } })
  const org = created.organization
  const owner = created.owner
  if (!owner) throw new Error('Representação criada sem dono.')
  await setPassword(supabaseUrl, serviceKey, owner.id)
  await organizations.update(org.id, { leadSegments: SEGMENTS, leadSources: SOURCES })

  // Equipe
  const createMember = new CreatePlatformUserUseCase(auth, users, memberships)
  const team: { role: Role; name: string; email: string }[] = [
    { role: Role.MANAGER, name: 'Supervisora Dev', email: `supervisor@${DOMAIN}` },
    { role: Role.BACKOFFICE, name: 'Administrativo Dev', email: `adm@${DOMAIN}` },
    { role: Role.SELLER, name: 'Vendedora Ana', email: `vendedor1@${DOMAIN}` },
    { role: Role.SELLER, name: 'Vendedor Bruno', email: `vendedor2@${DOMAIN}` },
    { role: Role.SELLER, name: 'Vendedora Carla', email: `vendedor3@${DOMAIN}` },
  ]
  const sellers: string[] = []
  for (const person of team) {
    const { member } = await createMember.execute({ organizationId: org.id, ...person })
    await setPassword(supabaseUrl, serviceKey, member.id)
    if (person.role === Role.SELLER) sellers.push(member.id)
  }

  // Leads pelos três funis
  const orgFunnels = await funnels.listByOrganization(org.id)
  const byKind = (kind: string) => orgFunnels.find((funnel) => funnel.kind === kind)
  const plan: [string, number][] = [
    ['COMMERCIAL', 18],
    ['BACKOFFICE', 6],
    ['POST_SALE', 6],
  ]
  let n = 0
  for (const [kind, total] of plan) {
    const funnel = byKind(kind)
    if (!funnel) continue
    for (let i = 0; i < total; i++) {
      n++
      const name = `${FIRST_NAMES[n % FIRST_NAMES.length]} ${LAST_NAMES[(n * 3) % LAST_NAMES.length]}`
      const stage = funnel.stages[i % funnel.stages.length]
      if (!stage) continue
      const seller = sellers[n % sellers.length] ?? null
      const lead = await leadRepo.create({
        organizationId: org.id,
        name,
        phone: `(11) 9${String(80000000 + n * 1371).slice(0, 4)}-${String(1000 + n).slice(-4)}`,
        email: `cliente${n}@exemplo.com`,
        segment: SEGMENTS[n % SEGMENTS.length] as string,
        valueCents: (50 + ((n * 37) % 400)) * 1000_00,
        source: SOURCES[n % SOURCES.length] as string,
        funnelId: funnel.id,
        stageId: stage.id,
        assignedUserId: seller,
        profession: 'Autônomo',
        incomeCents: (3 + (n % 12)) * 1000_00,
        maritalStatus: n % 2 ? 'Solteiro(a)' : 'Casado(a)',
      })
      if (kind === 'COMMERCIAL' && seller) {
        const due = new Date(Date.now() + ((n % 7) - 2) * DAY)
        await taskRepo.create({
          organizationId: org.id,
          leadId: lead.id,
          assignedUserId: seller,
          createdByUserId: seller,
          type: TASK_TYPES[n % TASK_TYPES.length] as string,
          title: `${TASK_TYPES[n % TASK_TYPES.length]} com ${name}`,
          dueAt: due,
          status: n % 4 === 0 ? 'concluida' : 'pendente',
        })
      }
    }
  }
  console.log(`✓ Base: "${ORG_NAME}" com ${team.length + 2} pessoas e ${n} leads.`)
  return org
}

async function loadWorld(services: Services, org: OrganizationRecord): Promise<World> {
  const members = await services.memberships.findActiveByOrganizationId(org.id)
  const people = members
    .filter((member) => member.status === 'ACTIVE')
    .map((member) => ({
      id: member.userId,
      name: member.name ?? member.email,
      email: member.email,
      role: member.role,
    }))
    .sort((a, b) => a.email.localeCompare(b.email))
  const owner = people.find((person) => person.role === Role.ADMIN)
  if (!owner) throw new Error(`"${org.name}" sem Dono.`)
  const orgFunnels = await services.funnels.listByOrganization(org.id)
  const funnelOf = (kind: FunnelRecord['kind']) => {
    const funnel = orgFunnels.find((item) => item.kind === kind)
    if (!funnel) throw new Error(`"${org.name}" sem funil ${kind}.`)
    return { ...funnel, stages: [...funnel.stages].sort((a, b) => a.position - b.position) }
  }
  return {
    org,
    owner,
    supervisor: people.find((person) => person.role === Role.MANAGER) ?? null,
    adm: people.find((person) => person.role === Role.BACKOFFICE) ?? null,
    sellers: people.filter((person) => person.role === Role.SELLER),
    commercial: funnelOf('COMMERCIAL'),
    backoffice: funnelOf('BACKOFFICE'),
    postSale: funnelOf('POST_SALE'),
  }
}

// ── 2. Equipe ───────────────────────────────────────────────────────────────

const TIER_BY_EMAIL: Record<string, MemberTier> = {
  [`supervisor@${DOMAIN}`]: 'platina',
  [`adm@${DOMAIN}`]: 'ouro',
  [`vendedor1@${DOMAIN}`]: 'diamante',
  [`vendedor2@${DOMAIN}`]: 'prata',
  [`vendedor3@${DOMAIN}`]: 'bronze',
  [`vendedor.sul1@${DOMAIN}`]: 'ouro',
  [`vendedor.sul2@${DOMAIN}`]: 'bronze',
}
const GOAL_BY_EMAIL: Record<string, number> = {
  [`supervisor@${DOMAIN}`]: 1_500_000_00,
  [`vendedor1@${DOMAIN}`]: 900_000_00,
  [`vendedor2@${DOMAIN}`]: 600_000_00,
  [`vendedor3@${DOMAIN}`]: 400_000_00,
  [`vendedor.sul1@${DOMAIN}`]: 500_000_00,
  [`vendedor.sul2@${DOMAIN}`]: 300_000_00,
}

async function seedTeam(services: Services, machine: TimeMachine, world: World, orgGoal: number) {
  const { database } = services
  // Dados da organização e perfis (idempotente — sempre reaplica).
  await services.organizations.update(world.org.id, {
    cnpj: world.org.name === ORG_NAME ? '12.345.678/0001-90' : '98.765.432/0001-10',
    phone: '(11) 3333-4444',
    website: 'https://exemplo.com',
    leadSegments: SEGMENTS,
    leadSources: SOURCES,
    leadTags: ['Quente', 'Morno', 'Frio', 'Retornar'],
    salesGoalCents: orgGoal,
    adhesionCcEmails: world.adm ? [world.adm.email] : [],
  })
  const everyone = [world.owner, world.supervisor, world.adm, ...world.sellers].filter(
    (person): person is Person => person !== null,
  )
  for (const [index, person] of everyone.entries()) {
    await database
      .update(users)
      .set({
        location: pick(CITIES, index).replace('/', ', '),
        instagramHandle: person.email.split('@')[0]?.replace(/[^a-z0-9.]/g, '') ?? null,
      })
      .where(eq(users.id, person.id))
  }
  // Dono não tem patente.
  await services.memberships.updateTier(world.owner.id, world.org.id, null)
  if (world.supervisor) {
    await services.memberships.updateSectors(world.supervisor.id, world.org.id, ['vendas'])
  }
  for (const seller of world.sellers) {
    await services.memberships.updatePersonalGoal(
      seller.id,
      world.org.id,
      Math.round((GOAL_BY_EMAIL[seller.email] ?? 300_000_00) * 1.3),
    )
  }

  // Patentes, metas e supervisor — pelos casos de uso, com histórico (uma vez só).
  const [logged] = await database
    .select({ value: count() })
    .from(activityLog)
    .where(
      and(
        eq(activityLog.organizationId, world.org.id),
        eq(activityLog.action, 'team.tier_updated'),
      ),
    )
  if ((logged?.value ?? 0) > 0) return
  await machine.travel(at(59, 9), async () => {
    for (const person of everyone) {
      const tier = TIER_BY_EMAIL[person.email]
      if (tier) {
        await services.tier.execute({
          actorUserId: world.owner.id,
          actorRole: Role.ADMIN,
          actorIsPlatformAdmin: false,
          targetUserId: person.id,
          targetRole: person.role,
          organizationId: world.org.id,
          tier,
        })
      }
      const goal = GOAL_BY_EMAIL[person.email]
      if (goal) {
        await services.goal.execute({
          actorUserId: world.owner.id,
          actorRole: Role.ADMIN,
          actorIsPlatformAdmin: false,
          targetUserId: person.id,
          targetRole: person.role,
          organizationId: world.org.id,
          salesGoalCents: goal,
        })
      }
    }
    // Vendedores 1 e 2 no time da Supervisora; o 3 fica sem supervisor.
    if (world.supervisor) {
      for (const seller of world.sellers.slice(0, 2)) {
        await services.supervisorLink.execute({
          actorUserId: world.owner.id,
          organizationId: world.org.id,
          targetUserId: seller.id,
          supervisorUserId: world.supervisor.id,
        })
      }
    }
  })
  console.log(`✓ Equipe de "${world.org.name}": patentes, metas e supervisor.`)
}

// ── 3. Administradoras ──────────────────────────────────────────────────────

async function seedAdministrators(services: Services, world: World, howMany: number) {
  const existing = await services.administratorRepo.list(world.org.id)
  if (existing.length > 0) return
  for (const administrator of ADMINISTRATORS.slice(0, howMany)) {
    await services.administratorRepo.create(world.org.id, administrator)
  }
  console.log(`✓ ${howMany} administradoras em "${world.org.name}".`)
}

// ── 4. Vendas ───────────────────────────────────────────────────────────────

type StoryKind = 'won' | 'lost' | 'open'

interface Story {
  kind: StoryKind
  seller: Person
  /** Dias atrás em que o lead entrou. */
  created: number
  /** Etapa alcançada no Comercial (índice) — Perdido/Aberto. */
  stage: number
  /** Dias atrás do Ganho/Perda (Aberto: 0). */
  outcome: number
  /** Aberto: dias (a partir de hoje) do prazo da próxima tarefa; negativo = atrasada. */
  dueIn?: number
  /** Aberto: reatribuído pelo gestor pra este vendedor. */
  reassignTo?: Person
}

interface SalesContext {
  services: Services
  machine: TimeMachine
  world: World
  /** Índice global do cliente (nomes, telefones e e-mails únicos). */
  next: () => number
  administratorNames: string[]
}

function assetFor(segment: string): { value: number; term: number; type: string } {
  switch (segment) {
    case 'Imóvel':
      return { value: between(18, 60) * 10_000_00, term: 200, type: 'Imóvel' }
    case 'Automóvel':
      return { value: between(6, 18) * 10_000_00, term: 80, type: 'Automóvel' }
    case 'Moto':
      return { value: between(15, 40) * 1_000_00, term: 60, type: 'Moto' }
    default:
      return { value: between(15, 30) * 1_000_00, term: 40, type: 'Serviços' }
  }
}

async function runStory(ctx: SalesContext, story: Story): Promise<void> {
  const { services, machine, world } = ctx
  const i = ctx.next()
  const name = `${pick(CLIENT_FIRST, i)} ${pick(CLIENT_LAST, i * 7 + 3)}`
  const segment = pick(SEGMENTS, i % 5 === 4 ? 0 : i)
  const source = pick(SOURCES, i * 3)
  const quotaCount = story.kind === 'won' && i % 4 === 1 ? 2 : 1
  const quotaAssets = Array.from({ length: quotaCount }, () => assetFor(segment))
  const valueCents = quotaAssets.reduce((total, quota) => total + quota.value, 0)
  const marital = pick(MARITAL, i)
  const seller = story.seller
  const sellerCtx = membershipOf(world, seller)
  const manager = world.supervisor ?? world.owner

  const firstStage = world.commercial.stages[0]
  if (!firstStage) throw new Error('Comercial sem etapas.')

  // Entrada do lead (como o formulário de novo lead: dados de qualificação junto).
  const lead: LeadRecord = await machine.travel(at(story.created, 9 + (i % 3), 10), async () => {
    const created = await services.leadRepo.create({
      organizationId: world.org.id,
      name,
      phone: `(${pick(DDDS, i)}) 9${String(6100 + i)}-${String(2000 + ((i * 137) % 8000)).padStart(4, '0')}`,
      email: `${name
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/\s+/g, '.')}${i}@exemplo.com`,
      segment,
      valueCents,
      quotaCount,
      source,
      funnelId: world.commercial.id,
      stageId: firstStage.id,
      assignedUserId: seller.id,
      tags: [pick(['Quente', 'Morno', 'Frio'], i)],
      profession: pick(PROFESSIONS, i),
      incomeCents: between(4, 25) * 1000_00,
      maritalStatus: marital,
      cpf: `${String(100 + i).padStart(3, '0')}.${String(200 + ((i * 7) % 700)).padStart(3, '0')}.${String(300 + ((i * 11) % 600)).padStart(3, '0')}-${String(i % 100).padStart(2, '0')}`,
    })
    await services.activity.record({
      organizationId: world.org.id,
      actorUserId: seller.id,
      action: 'lead.created',
      entityType: 'lead',
      entityId: created.id,
      entityLabel: created.name,
      metadata: {
        funnelName: world.commercial.name,
        stageName: firstStage.name,
        valueCents,
        segment,
        source,
      },
    })
    return created
  })

  // Primeiro contato já registrado.
  await machine.travel(at(story.created, 11, 30), () =>
    services.createTask.execute({
      userId: seller.id,
      membership: sellerCtx,
      leadId: lead.id,
      assignedUserId: seller.id,
      type: 'Ligação',
      title: `Primeiro contato com ${name}`,
      dueAt: at(story.created, 11, 30),
      status: 'concluida',
    }),
  )

  const lastStage = world.commercial.stages.length - 1
  const targetStage = story.kind === 'won' ? lastStage : Math.min(story.stage, lastStage - 1)
  const finalDay = story.kind === 'won' ? story.outcome + 1 : story.outcome
  for (let step = 1; step <= targetStage; step++) {
    const day = Math.round(story.created - ((story.created - finalDay) * step) / (targetStage + 1))
    const stage = world.commercial.stages[step]
    if (!stage) continue
    await machine.travel(at(day, 10 + step, 15), () =>
      services.updateLead.execute({
        id: lead.id,
        userId: seller.id,
        membership: sellerCtx,
        changes: { stageId: stage.id },
      }),
    )
    if (step === 1) {
      await machine.travel(at(day, 15, 40), () =>
        services.createComment.execute({
          leadId: lead.id,
          userId: seller.id,
          membership: sellerCtx,
          text: pick(COMMENTS, i),
        }),
      )
    }
    if (step === 2) {
      const asset = quotaAssets[0] ?? assetFor(segment)
      const total = Math.round((valueCents * 1.18) / asset.term)
      const proposal = await machine.travel(at(day, 16, 5), () =>
        services.createProposal.execute({
          leadId: lead.id,
          userId: seller.id,
          membership: sellerCtx,
          downPaymentCents: Math.round(valueCents * 0.1),
          termMonths: asset.term,
          tableName: `Tabela ${segment} 2026`,
          installments: [
            { from: 1, to: 12, amountCents: Math.round(total * 1.15) },
            { from: 13, to: asset.term, amountCents: total },
          ],
        }),
      )
      // Metade das simulações vai pro cliente pelo link — e ele abre.
      if (proposal && i % 2 === 0) {
        await services.proposals.enableSharing(proposal.id, seller.id)
        const viewedAt = at(Math.max(day - 1, 0), 20, 30)
        if (viewedAt.getTime() < Date.now()) {
          await services.proposals.recordView(proposal.id, viewedAt)
          await machine.travel(viewedAt, () =>
            services.notificationRepo.notify({
              organizationId: world.org.id,
              userId: seller.id,
              actorUserId: null,
              type: 'proposal.viewed',
              taskId: null,
              title: lead.name,
              metadata: {
                leadId: lead.id,
                funnelId: lead.funnelId,
                proposalId: proposal.id,
                viewedAt: viewedAt.toISOString(),
              },
            }),
          )
        }
      }
    }
  }

  if (story.kind === 'open') await finishOpen(ctx, story, lead, i)
  if (story.kind === 'lost') {
    await machine.travel(at(story.outcome, 17, 20), () =>
      services.updateLead.execute({
        id: lead.id,
        userId: manager.id,
        membership: membershipOf(world, manager),
        changes: { lost: true, ...pick(LOST_REASONS, i) },
      }),
    )
  }
  if (story.kind === 'won') await finishWon(ctx, story, lead, i, quotaAssets, marital)
}

async function finishOpen(ctx: SalesContext, story: Story, lead: LeadRecord, i: number) {
  const { services, machine, world } = ctx
  let owner = story.seller
  if (story.reassignTo) {
    const manager = world.supervisor ?? world.owner
    const to = story.reassignTo
    await machine.travel(at(Math.max(story.created - 2, 0), 9, 45), () =>
      services.updateLead.execute({
        id: lead.id,
        userId: manager.id,
        membership: membershipOf(world, manager),
        changes: { assignedUserId: to.id },
      }),
    )
    owner = to
  }
  const dueIn = story.dueIn ?? 2
  const type = pick(TASK_TYPES, i)
  await machine.travel(at(Math.max(0, Math.min(story.created, -dueIn + 3)), 8, 50), () =>
    services.createTask.execute({
      userId: owner.id,
      membership: membershipOf(world, owner),
      leadId: lead.id,
      assignedUserId: owner.id,
      type,
      title: `${type} com ${lead.name}`,
      notes: dueIn < 0 ? 'Cliente pediu retorno — ainda não falei com ele.' : null,
      dueAt: at(-dueIn, 10 + (i % 7), 0),
    }),
  )
}

async function finishWon(
  ctx: SalesContext,
  story: Story,
  lead: LeadRecord,
  i: number,
  quotaAssets: { value: number; term: number; type: string }[],
  marital: string,
) {
  const { services, machine, world } = ctx
  const seller = story.seller
  const sellerCtx = membershipOf(world, seller)
  const W = story.outcome

  // Ficha de adesão completa + documentos, na véspera do Ganho.
  await machine.travel(at(W + 1, 14, 0), () =>
    services.saveAdhesion.execute({
      leadId: lead.id,
      userId: seller.id,
      membership: sellerCtx,
      fields: {
        sellerUserId: seller.id,
        birthplace: pick(CITIES, i + 2),
        spouseName: /casad|uni/i.test(marital) ? pick(SPOUSES, i) : null,
        phone2: `(11) 9${String(5100 + i)}-${String(3000 + i).slice(-4)}`,
        address: `${pick(STREETS, i)}, ${100 + i * 7} - ${pick(CITIES, i)}`,
        zipCode: `${String(10000 + i * 523).slice(0, 5)}-${String(100 + i).slice(-3)}`,
        preferredAdministrator: pick(ctx.administratorNames, i),
        contactHours: pick(['Manhã', 'Tarde', 'Noite', 'Horário comercial'], i),
        notes: i % 3 === 0 ? 'Cliente quer ofertar lance na 3ª assembleia.' : null,
        quotas: quotaAssets.map((asset, index) => ({
          administrator: pick(ctx.administratorNames, i + index),
          assetValueCents: asset.value,
          assetCode: `BEM-${1000 + i * 10 + index}`,
          planTable: `Tabela ${asset.type} 2026 · ${asset.term} meses`,
          assetType: asset.type,
          groupCode: `G${3000 + i * 3 + index}`,
          quotaNumber: String(100 + ((i * 13 + index) % 800)).padStart(4, '0'),
          downPaymentCents: Math.round(asset.value * 0.15),
          prepaidInstallments: 1,
          paymentMethod: pick(['Boleto', 'Débito em conta', 'Boleto', 'PIX'], i + index),
          installmentDueDay: pick([5, 10, 15, 20], i + index),
          termMonths: asset.term,
          installments: [],
          contractNumber: null,
          contractDate: null,
          paymentDate: null,
          paidAmountCents: null,
          bidCents: null,
          embeddedPercent: null,
          ownResourcesCents: null,
          commissionPercent: pick([1, 1.2, 1.5, 2], i + index),
        })),
      },
    }),
  )
  if (i % 3 !== 2) {
    const docs = [
      { name: 'RG do cliente', fileName: 'rg-cliente.pdf', kind: 'identity_document' },
      { name: 'Comprovante de residência', fileName: 'comprovante.pdf', kind: 'proof_of_address' },
    ]
    for (const doc of docs) {
      await machine.travel(at(W + 1, 14, 30), () =>
        services.uploadDocument.execute({
          leadId: lead.id,
          userId: seller.id,
          membership: sellerCtx,
          name: doc.name,
          fileName: doc.fileName,
          contentType: 'application/pdf',
          data: tinyPdf(`Documento ficticio de teste - ${doc.fileName}`),
        }),
      )
    }
  }

  // Ganho: cria as comissões e o(s) card(s) no ADM.
  await machine.travel(at(W, 16, 45), () =>
    services.updateLead.execute({
      id: lead.id,
      userId: seller.id,
      membership: sellerCtx,
      changes: { won: true },
    }),
  )

  const admCopies = await services.database
    .select({ id: leads.id, name: leads.name })
    .from(leads)
    .where(and(eq(leads.funnelId, world.backoffice.id), eq(leads.clientId, lead.id)))
    .orderBy(asc(leads.name))
  for (const copy of admCopies) await progressBackoffice(ctx, copy, lead.id, W, i)
}

async function progressBackoffice(
  ctx: SalesContext,
  copy: { id: string; name: string },
  clientId: string,
  W: number,
  i: number,
) {
  const { services, machine, world } = ctx
  const operator = world.adm ?? world.owner
  const operatorCtx = membershipOf(world, operator)
  const check = (itemKey: string, day: number, hour: number) =>
    machine.travel(at(day, hour, 20), () =>
      services.toggleChecklist.execute({
        leadId: copy.id,
        userId: operator.id,
        membership: operatorCtx,
        itemKey,
        checked: true,
      }),
    )
  const moveTo = (stageName: string, day: number) => {
    const stage = world.backoffice.stages.find((item) => item.name === stageName)
    if (!stage) return Promise.resolve(null)
    return machine.travel(at(day, 15, 10), () =>
      services.updateLead.execute({
        id: copy.id,
        userId: operator.id,
        membership: operatorCtx,
        changes: { stageId: stage.id },
      }),
    )
  }

  // Tarefa do setor ADM aberta pelo vendedor.
  const lead = await services.leadRepo.findById(copy.id, { organizationIds: [world.org.id] })
  if (lead?.assignedUserId) {
    const seller = world.sellers.find((person) => person.id === lead.assignedUserId)
    if (seller) {
      const task = await machine.travel(at(W, 17, 30), () =>
        services.createTask.execute({
          userId: seller.id,
          membership: membershipOf(world, seller),
          leadId: copy.id,
          assignedSector: 'adm' satisfies MemberSector,
          type: 'Follow-up',
          title: `Conferir documentos — ${copy.name}`,
          dueAt: at(W - 1, 12, 0),
        }),
      )
      if (W >= 2) {
        await machine.travel(at(W - 1, 11, 0), () =>
          services.updateTask.execute({
            id: task.id,
            userId: operator.id,
            membership: operatorCtx,
            changes: { assignedUserId: operator.id, status: 'concluida' },
          }),
        )
      }
    }
  }

  if (W < 3) return
  await check('docs_checked', W - 1, 10)
  if (W < 9) return
  await check('proposal_typed', W - 2, 11) // → Enviado
  await moveTo('Checado', W - 3)
  if (W < 17) {
    if (i % 2 === 0) {
      await moveTo('Pendência', W - 4)
      await machine.travel(at(W - 4, 15, 30), () =>
        services.createComment.execute({
          leadId: copy.id,
          userId: operator.id,
          membership: operatorCtx,
          text: 'Administradora pediu comprovante de renda atualizado.',
        }),
      )
    }
    return
  }
  await check('first_boleto_sent', W - 4, 9)
  await check('quota_effective', W - 5, 10) // → Efetivado
  await machine.travel(at(W - 5, 16, 0), () =>
    services.updateLead.execute({
      id: copy.id,
      userId: operator.id,
      membership: operatorCtx,
      changes: { won: true },
    }),
  )

  const [postSale] = await services.database
    .select({ id: leads.id })
    .from(leads)
    .where(
      and(
        eq(leads.funnelId, world.postSale.id),
        eq(leads.clientId, clientId),
        eq(leads.name, copy.name),
      ),
    )
  if (postSale) await progressPostSale(ctx, postSale.id, W - 5, i)
}

async function progressPostSale(ctx: SalesContext, leadId: string, P: number, i: number) {
  const { services, machine, world } = ctx
  const operator = world.adm ?? world.owner
  const operatorCtx = membershipOf(world, operator)
  const check = (itemKey: string, day: number) =>
    machine.travel(at(day, 10, 40), () =>
      services.toggleChecklist.execute({
        leadId,
        userId: operator.id,
        membership: operatorCtx,
        itemKey,
        checked: true,
      }),
    )
  const answer = (paid: boolean, day: number) =>
    machine.travel(at(day, 9, 30), () =>
      services.answerPayment.execute({
        leadId,
        userId: operator.id,
        membership: operatorCtx,
        paid,
        now: at(day, 9, 30),
      }),
    )

  if (P < 2) return
  await check('welcome_done', P - 1) // → Aguardando 1º boleto
  if (P < 12) return
  await answer(true, P - 10) // 1ª parcela → Em dia
  if (P < 25) return
  await check('first_assembly', P - 20)
  if (P < 40) return
  await answer(i % 3 !== 0, P - 38) // 2ª parcela: paga ou atrasada
  if (P >= 45 && i % 3 === 1) await check('contemplated', P - 42)
}

/** Status das comissões conforme a idade do Ganho; % do Supervisor e da Representação. */
async function settleCommissions(services: Services, world: World) {
  const { database, commissionRepo } = services
  const sellerRows = await database
    .select({ id: commissions.id, wonAt: commissions.wonAt, pay: commissions.expectedPayDate })
    .from(commissions)
    .where(eq(commissions.organizationId, world.org.id))
  const uplineRows = await database
    .select({
      id: uplineCommissions.id,
      wonAt: uplineCommissions.wonAt,
      pay: uplineCommissions.expectedPayDate,
      kind: uplineCommissions.kind,
    })
    .from(uplineCommissions)
    .where(eq(uplineCommissions.organizationId, world.org.id))
  const rows = [
    ...sellerRows.map((row) => ({ ...row, kind: 'SELLER' })),
    ...uplineRows.map((row) => ({ ...row })),
  ]
  for (const row of rows) {
    const age = (NOW.getTime() - row.wonAt.getTime()) / DAY
    const payDay = new Date(`${row.pay}T15:00:00Z`)
    const confirmedAt = new Date(row.wonAt.getTime() + 2 * DAY)
    const percent = row.kind === 'SUPERVISOR' ? 0.5 : row.kind === 'REPRESENTATION' ? 1 : undefined
    const base = percent === undefined ? {} : { percent }
    if (age >= 25 && payDay.getTime() < NOW.getTime()) {
      await commissionRepo.update(row.id, world.org.id, {
        ...base,
        status: 'PAID',
        confirmedAt,
        confirmedByUserId: world.owner.id,
        paidAt: payDay,
        paidByUserId: world.owner.id,
      })
    } else if (age >= 10) {
      await commissionRepo.update(row.id, world.org.id, {
        ...base,
        status: 'CONFIRMED',
        confirmedAt,
        confirmedByUserId: world.owner.id,
      })
    } else if (percent !== undefined && age >= 4) {
      await commissionRepo.update(row.id, world.org.id, base)
    }
  }
  return rows.length
}

/** Atividade do dia a dia (ofensiva, XP, ranking de atividade): comentários
 * dos vendedores e da supervisora e tarefas concluídas pelo ADM, em dias
 * úteis. Inserts diretos com a data certa (volume grande). */
async function seedDailyActivity(services: Services, world: World) {
  const { database } = services
  const commercialLeads = await database
    .select({ id: leads.id, name: leads.name, assignedUserId: leads.assignedUserId })
    .from(leads)
    .where(and(eq(leads.funnelId, world.commercial.id), isNull(leads.lostAt)))
  // Quantos dias seguidos (até hoje) cada um manteve — e a chance nos outros dias.
  const profile = (person: Person, index: number) =>
    person.role === Role.MANAGER
      ? { streak: 3, chance: 0.5 }
      : ([
          { streak: 30, chance: 0.8 },
          { streak: 9, chance: 0.65 },
          { streak: 0, chance: 0.45 },
        ][index] ?? { streak: 4, chance: 0.5 })
  const people = [...world.sellers, ...(world.supervisor ? [world.supervisor] : [])]
  let total = 0
  for (const [index, person] of people.entries()) {
    const mine = commercialLeads.filter(
      (lead) => person.role === Role.MANAGER || lead.assignedUserId === person.id,
    )
    if (mine.length === 0) continue
    const { streak, chance } = profile(person, index)
    const commentRows: (typeof leadComments.$inferInsert)[] = []
    const activityRows: (typeof activityLog.$inferInsert)[] = []
    for (let daysAgo = 60; daysAgo >= 0; daysAgo--) {
      const when = at(daysAgo, 9 + (daysAgo % 8), (daysAgo * 7) % 60)
      if (when.getTime() > Date.now() - 10 * MINUTE) continue
      // Vendedor 3 parou há 3 dias (ofensiva quebrada).
      if (streak === 0 && daysAgo <= 3) continue
      const inStreak = daysAgo < streak
      if (!isWeekday(when) && !inStreak) continue
      if (!inStreak && random() > chance) continue
      const lead = pick(mine)
      const text = pick(COMMENTS)
      commentRows.push({ leadId: lead.id, userId: person.id, text, createdAt: when })
      activityRows.push({
        organizationId: world.org.id,
        actorUserId: person.id,
        action: 'lead.comment_added',
        entityType: 'lead',
        entityId: lead.id,
        entityLabel: lead.name,
        metadata: { preview: text },
        createdAt: when,
      })
    }
    if (commentRows.length > 0) {
      await database.insert(leadComments).values(commentRows)
      await database.insert(activityLog).values(activityRows)
      total += commentRows.length
    }
  }

  // ADM: tarefas do setor concluídas.
  const adm = world.adm
  if (adm) {
    const cards = await database
      .select({ id: leads.id, name: leads.name })
      .from(leads)
      .where(inArray(leads.funnelId, [world.backoffice.id, world.postSale.id]))
    if (cards.length > 0) {
      for (let daysAgo = 45; daysAgo >= 1; daysAgo--) {
        const when = at(daysAgo, 10, 15)
        if (!isWeekday(when) || random() > 0.7) continue
        const card = pick(cards)
        const title = pick([
          `Cobrar boleto — ${card.name}`,
          `Atualizar cadastro na administradora — ${card.name}`,
          `Enviar boas-vindas — ${card.name}`,
        ])
        const [task] = await database
          .insert(tasks)
          .values({
            organizationId: world.org.id,
            leadId: card.id,
            assignedUserId: adm.id,
            createdByUserId: adm.id,
            type: 'Follow-up',
            title,
            status: 'concluida',
            dueAt: when,
            completedAt: new Date(when.getTime() + 2 * HOUR),
            createdAt: when,
            updatedAt: new Date(when.getTime() + 2 * HOUR),
          })
          .returning({ id: tasks.id })
        if (!task) throw new Error('Falha ao criar tarefa do ADM.')
        await database.insert(activityLog).values({
          organizationId: world.org.id,
          actorUserId: adm.id,
          action: 'task.completed',
          entityType: 'task',
          entityId: task.id,
          entityLabel: title,
          metadata: { taskType: 'Follow-up' },
          createdAt: new Date(when.getTime() + 2 * HOUR),
        })
        total++
      }
    }
  }
  return total
}

/** Leads antigos (da base) espalhados no tempo, em vez de todos "de hoje". */
async function spreadBaseLeads(services: Services, world: World) {
  const { database } = services
  const rows = await database
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.organizationId, world.org.id), isNull(leads.clientId)))
    .orderBy(asc(leads.createdAt))
  for (const [index, row] of rows.slice(0, 30).entries()) {
    const created = at(45 - index, 9 + (index % 8), (index * 13) % 60)
    await database
      .update(leads)
      .set({ createdAt: created, stageChangedAt: new Date(created.getTime() + 3 * DAY) })
      .where(eq(leads.id, row.id))
  }
}

async function seedSales(
  services: Services,
  machine: TimeMachine,
  world: World,
  plan: { won: number[]; lost: [number, number][]; open: number[]; dueIn: number[] },
  phonePrefix: number,
) {
  const [existing] = await services.database
    .select({ value: count() })
    .from(commissions)
    .where(eq(commissions.organizationId, world.org.id))
  if ((existing?.value ?? 0) > 0) return

  if (world.org.name === ORG_NAME) await spreadBaseLeads(services, world)

  let counter = phonePrefix
  const administratorNames = (await services.administratorRepo.list(world.org.id)).map(
    (administrator) => administrator.name,
  )
  if (administratorNames.length === 0) throw new Error('Cadastre as administradoras antes.')
  const ctx: SalesContext = { services, machine, world, next: () => counter++, administratorNames }
  const sellers = world.sellers
  if (sellers.length === 0) throw new Error(`"${world.org.name}" sem vendedores.`)
  // Mais vendas pro vendedor 1, menos pro último — ranking com diferença.
  const sellerFor = (index: number) =>
    pick(sellers, [0, 1, 0, 2, 1, 0, 1, 0, 2, 0, 1, 2, 0, 1][index % 14] ?? 0)

  const stories: Story[] = [
    ...plan.won.map(
      (W, index): Story => ({
        kind: 'won',
        seller: sellerFor(index),
        created: W + 8 + (index % 4) * 3,
        stage: 0,
        outcome: W,
      }),
    ),
    ...plan.lost.map(
      ([created, stage], index): Story => ({
        kind: 'lost',
        seller: sellerFor(index + 3),
        created,
        stage,
        outcome: Math.max(created - 4 - stage * 2, 0),
      }),
    ),
    ...plan.open.map((created, index): Story => {
      const seller = sellerFor(index + 5)
      const other = sellers.find((person) => person.id !== seller.id)
      return {
        kind: 'open',
        seller,
        created,
        stage: Math.min(3, Math.floor(created / 6)),
        outcome: 0,
        dueIn: plan.dueIn[index] ?? 3,
        ...(index % 3 === 1 && other ? { reassignTo: other } : {}),
      }
    }),
  ]
  for (const story of stories) await runStory(ctx, story)
  const settled = await settleCommissions(services, world)
  const daily = world.org.name === ORG_NAME ? await seedDailyActivity(services, world) : 0
  console.log(
    `✓ Vendas em "${world.org.name}": ${stories.length} leads novos (${plan.won.length} ganhos), ${settled} comissões, ${daily} atividades do dia a dia.`,
  )
}

// ── 5. Fichas das cotas antigas do ADM/Pós-venda ────────────────────────────

async function backfillAdhesions(services: Services, world: World) {
  const { database } = services
  const rows = await database
    .select({
      id: leads.id,
      name: leads.name,
      stageId: leads.stageId,
      funnelId: leads.funnelId,
      valueCents: leads.valueCents,
      segment: leads.segment,
      assignedUserId: leads.assignedUserId,
      adhesion: leadAdhesions.leadId,
    })
    .from(leads)
    .leftJoin(leadAdhesions, eq(leadAdhesions.leadId, leads.id))
    .where(inArray(leads.funnelId, [world.backoffice.id, world.postSale.id]))
  const administratorNames = (await services.administratorRepo.list(world.org.id)).map(
    (administrator) => administrator.name,
  )
  const operator = world.adm ?? world.owner
  let filled = 0
  for (const [index, row] of rows.entries()) {
    if (row.adhesion) continue
    await services.adhesions.upsert({
      leadId: row.id,
      organizationId: world.org.id,
      updatedByUserId: operator.id,
      sellerUserId: row.assignedUserId,
      birthplace: pick(CITIES, index),
      spouseName: null,
      phone2: null,
      address: `${pick(STREETS, index + 1)}, ${200 + index * 11} - ${pick(CITIES, index)}`,
      zipCode: `0${String(1300 + index * 37).slice(0, 4)}-${String(100 + index).slice(-3)}`,
      preferredAdministrator: null,
      contactHours: 'Horário comercial',
      notes: null,
      quotas: [
        {
          administrator: pick(
            administratorNames.length > 0 ? administratorNames : ['Embracon'],
            index,
          ),
          assetValueCents: row.valueCents,
          assetCode: `BEM-${500 + index}`,
          planTable: `Tabela ${row.segment} 2026`,
          assetType: row.segment,
          groupCode: `G${2000 + index}`,
          quotaNumber: String(300 + index).padStart(4, '0'),
          downPaymentCents: Math.round(row.valueCents * 0.1),
          prepaidInstallments: 1,
          paymentMethod: 'Boleto',
          installmentDueDay: pick([5, 10, 15, 20], index),
          termMonths: null,
          installments: [],
          contractNumber: null,
          contractDate: null,
          paymentDate: null,
          paidAmountCents: null,
          bidCents: null,
          embeddedPercent: null,
          ownResourcesCents: null,
          commissionPercent: 1.5,
        },
      ],
    })
    // Checklist coerente com a etapa em que o card já está.
    const funnel = row.funnelId === world.backoffice.id ? world.backoffice : world.postSale
    const position = funnel.stages.findIndex((stage) => stage.id === row.stageId)
    const items =
      funnel.kind === 'BACKOFFICE'
        ? ['docs_checked', 'proposal_typed', 'first_boleto_sent', 'quota_effective'].slice(
            0,
            Math.max(0, position),
          )
        : ['welcome_done', 'first_installment_paid', 'first_assembly', 'contemplated'].slice(
            0,
            Math.max(0, position),
          )
    for (const item of items) {
      await database.execute(
        sql`INSERT INTO lead_checklist_items (lead_id, item_key, checked_by_user_id, checked_at) VALUES (${row.id}, ${item}, ${operator.id}, ${at(20 - index, 10).toISOString()}::timestamptz) ON CONFLICT DO NOTHING`,
      )
    }
    filled++
  }
  if (filled > 0) console.log(`✓ Fichas de ${filled} cotas antigas do ADM/Pós-venda.`)
}

// ── 6. Chat, fila de leads e notificações ───────────────────────────────────

async function seedChat(services: Services, machine: TimeMachine, world: World) {
  const { database } = services
  const [existing] = await database
    .select({ value: count() })
    .from(chatConversations)
    .where(eq(chatConversations.organizationId, world.org.id))
  if ((existing?.value ?? 0) > 0) return
  const adm = world.adm
  if (!adm || !world.supervisor) return
  const supervisor = world.supervisor

  // Clientes ganhos com card no ADM: conversa vendedor ↔ ADM.
  const won = await database
    .select({
      id: leads.id,
      name: leads.name,
      assignedUserId: leads.assignedUserId,
      wonAt: leads.wonAt,
    })
    .from(leads)
    .where(and(eq(leads.funnelId, world.commercial.id), lt(leads.wonAt, NOW)))
    .orderBy(asc(leads.wonAt))
  let messages = 0
  for (const [index, lead] of won.slice(-5).entries()) {
    const seller = world.sellers.find((person) => person.id === lead.assignedUserId)
    if (!seller || !lead.wonAt) continue
    const daysAgo = Math.max(0, Math.floor((NOW.getTime() - lead.wonAt.getTime()) / DAY))
    const sellerCtx = membershipOf(world, seller)
    const admCtx = membershipOf(world, adm)
    const summary = await machine.travel(at(daysAgo, 17, 0), () =>
      services.chat.openClient({ userId: seller.id, membership: sellerCtx, leadId: lead.id }),
    )
    if (!summary) continue
    const conversationId = summary.conversation.id
    const lines: [Person, MembershipContext, string, number][] = [
      [seller, sellerCtx, CHAT_LINES[0] ?? '', 5],
      [adm, admCtx, CHAT_LINES[1] ?? '', 40],
      [seller, sellerCtx, CHAT_LINES[2] ?? '', 55],
    ]
    for (const [author, membership, body, minute] of lines) {
      await machine.travel(at(daysAgo, 17, minute), () =>
        services.chat.send({ userId: author.id, membership, conversationId, body }),
      )
      messages++
    }
    if (index % 2 === 0) {
      await machine.travel(at(daysAgo, 18, 5), () =>
        services.chat.createTaskFromChat({
          userId: seller.id,
          membership: sellerCtx,
          conversationId,
          title: `Enviar 1º boleto pro ${lead.name}`,
          assignedSector: 'adm',
          dueAt: at(daysAgo - 2, 12, 0),
        }),
      )
      messages++
    }
    // O ADM leu; as mais recentes ficam sem ler pro vendedor.
    if (daysAgo > 2) {
      await machine.travel(at(daysAgo, 18, 30), () =>
        services.chat.markRead({ userId: adm.id, membership: admCtx, conversationId }),
      )
    }
  }

  // Conversas diretas.
  const directs: [Person, Person, string[], number][] = [
    [
      world.owner,
      supervisor,
      [
        'Bom dia! Como está o time pra fechar a meta do mês?',
        'Bom dia! Ana está voando, Bruno com 3 propostas quentes.',
        'Ótimo. Vamos fazer uma reunião rápida na sexta?',
      ],
      2,
    ],
    [
      supervisor,
      world.sellers[0] ?? supervisor,
      ['Parabéns pela venda de ontem!', 'Obrigada! Já tem outra encaminhada pra semana.'],
      1,
    ],
    [
      world.sellers[1] ?? supervisor,
      adm,
      ['Consegue ver se a Embracon já liberou o grupo do meu cliente?', 'Vejo agora de manhã.'],
      0,
    ],
  ]
  for (const [from, to, lines, daysAgo] of directs) {
    if (from.id === to.id) continue
    const summary = await machine.travel(at(daysAgo, 8, 30), () =>
      services.chat.openDirect({
        userId: from.id,
        membership: membershipOf(world, from),
        otherUserId: to.id,
      }),
    )
    for (const [index, body] of lines.entries()) {
      const author = index % 2 === 0 ? from : to
      await machine.travel(at(daysAgo, 8, 35 + index * 6), () =>
        services.chat.send({
          userId: author.id,
          membership: membershipOf(world, author),
          conversationId: summary.conversation.id,
          body,
        }),
      )
      messages++
    }
  }

  // Mensagem direta "sobre um cliente" (card do cliente na conversa).
  const about = won.at(-1)
  const aboutSeller = world.sellers.find((person) => person.id === about?.assignedUserId)
  if (about && aboutSeller) {
    await machine.travel(at(0, 7, 50), () =>
      services.chat.sendDirectAboutLead({
        userId: supervisor.id,
        membership: membershipOf(world, supervisor),
        otherUserId: aboutSeller.id,
        leadId: about.id,
        body: 'Esse cliente tem perfil pra uma segunda cota. Vale oferecer!',
      }),
    )
    messages++
  }
  console.log(`✓ Chat em "${world.org.name}": ${messages} mensagens.`)
}

async function seedLeadQueue(services: Services, world: World) {
  const { database } = services
  const settings = await services.queue.getSettings(world.org.id)
  if (settings.memberUserIds.length > 0) return
  if (world.sellers.length === 0) return
  await services.queueSettings.execute({
    organizationId: world.org.id,
    enabled: true,
    timeoutMinutes: 10,
    memberUserIds: world.sellers.map((seller) => seller.id),
    now: NOW,
  })

  // Histórico: leads do Site/Instagram oferecidos pela fila.
  const incoming = await database
    .select({
      id: leads.id,
      name: leads.name,
      assignedUserId: leads.assignedUserId,
      createdAt: leads.createdAt,
      funnelId: leads.funnelId,
      source: leads.source,
    })
    .from(leads)
    .where(
      and(
        eq(leads.funnelId, world.commercial.id),
        inArray(leads.source, ['Site', 'Instagram']),
        isNull(leads.clientId),
      ),
    )
    .orderBy(asc(leads.createdAt))
  const offers: (typeof leadOffers.$inferInsert)[] = []
  const notes: (typeof notifications.$inferInsert)[] = []
  for (const [index, lead] of incoming.slice(-8).entries()) {
    const accepted = world.sellers.find((seller) => seller.id === lead.assignedUserId)
    if (!accepted) continue
    const offeredAt = lead.createdAt
    // Às vezes o primeiro da fila deixou passar.
    const missed = world.sellers.find((seller) => seller.id !== accepted.id)
    let cursor = offeredAt
    if (missed && index % 2 === 0) {
      offers.push({
        organizationId: world.org.id,
        leadId: lead.id,
        userId: missed.id,
        status: index % 4 === 0 ? 'expired' : 'declined',
        offeredAt: cursor,
        expiresAt: new Date(cursor.getTime() + 10 * MINUTE),
        respondedAt: new Date(cursor.getTime() + (index % 4 === 0 ? 10 : 3) * MINUTE),
      })
      notes.push({
        organizationId: world.org.id,
        userId: missed.id,
        type: 'lead.offered',
        title: lead.name,
        metadata: { leadId: lead.id, funnelId: lead.funnelId },
        createdAt: cursor,
        pushedAt: cursor,
      })
      cursor = new Date(cursor.getTime() + 10 * MINUTE)
    }
    offers.push({
      organizationId: world.org.id,
      leadId: lead.id,
      userId: accepted.id,
      status: 'accepted',
      offeredAt: cursor,
      expiresAt: new Date(cursor.getTime() + 10 * MINUTE),
      respondedAt: new Date(cursor.getTime() + 2 * MINUTE),
    })
    notes.push({
      organizationId: world.org.id,
      userId: accepted.id,
      type: 'lead.offered',
      title: lead.name,
      metadata: { leadId: lead.id, funnelId: lead.funnelId },
      createdAt: cursor,
      pushedAt: cursor,
    })
    for (const manager of [world.owner, world.supervisor]) {
      if (!manager) continue
      notes.push({
        organizationId: world.org.id,
        userId: manager.id,
        type: 'lead.received',
        title: lead.name,
        metadata: {
          leadId: lead.id,
          funnelId: lead.funnelId,
          source: lead.source,
          assignedToYou: false,
        },
        createdAt: offeredAt,
        pushedAt: offeredAt,
      })
    }
  }
  if (offers.length > 0) await database.insert(leadOffers).values(offers)
  if (notes.length > 0) await database.insert(notifications).values(notes)
  // Ordem da fila: quem recebeu por último vai pro fim.
  for (const [index, seller] of world.sellers.entries()) {
    await database
      .update(leadQueueMembers)
      .set({ lastOfferedAt: at(index, 9 + index, 0) })
      .where(
        and(
          eq(leadQueueMembers.organizationId, world.org.id),
          eq(leadQueueMembers.userId, seller.id),
        ),
      )
  }
  console.log(`✓ Fila de leads ligada em "${world.org.name}" com ${offers.length} ofertas.`)
}

async function seedNotifications(services: Services, machine: TimeMachine, world: World) {
  const { database } = services
  const [existing] = await database
    .select({ value: count() })
    .from(notifications)
    .where(
      and(eq(notifications.organizationId, world.org.id), eq(notifications.type, 'commission.due')),
    )
  if ((existing?.value ?? 0) > 0) return

  // Aviso de sexta: comissões previstas pra cada sexta das últimas semanas.
  const rows = await database
    .select({
      seller: commissions.sellerUserId,
      pay: commissions.expectedPayDate,
      credit: commissions.creditCents,
      percent: commissions.percent,
    })
    .from(commissions)
    .where(eq(commissions.organizationId, world.org.id))
  const byDay = new Map<string, { seller: string; cents: number }[]>()
  for (const row of rows) {
    if (new Date(`${row.pay}T11:00:00Z`).getTime() > Date.now()) continue
    const cents = Math.round((row.credit * Number(row.percent ?? 1)) / 100)
    const list = byDay.get(row.pay) ?? []
    list.push({ seller: row.seller, cents })
    byDay.set(row.pay, list)
  }
  const brl = (cents: number) =>
    (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  let sent = 0
  for (const [payDate, items] of byDay) {
    const when = new Date(`${payDate}T11:05:00Z`) // 08:05 em Brasília
    await machine.travel(when, async () => {
      const sellers = new Map<string, { total: number; count: number }>()
      for (const item of items) {
        const current = sellers.get(item.seller) ?? { total: 0, count: 0 }
        sellers.set(item.seller, { total: current.total + item.cents, count: current.count + 1 })
      }
      for (const [seller, { total, count: quotas }] of sellers) {
        await services.notificationRepo.notify({
          organizationId: world.org.id,
          userId: seller,
          actorUserId: null,
          type: 'commission.due',
          taskId: null,
          title: `Previsão de comissão pra hoje: ${brl(total)} (${quotas} ${quotas === 1 ? 'cota' : 'cotas'})`,
          metadata: { audience: 'seller', totalCents: total, count: quotas, payDate },
          dedupeKey: `commission.due:${payDate}:seller`,
        })
        sent++
      }
      const total = items.reduce((sum, item) => sum + item.cents, 0)
      await services.notificationRepo.notify({
        organizationId: world.org.id,
        userId: world.owner.id,
        actorUserId: null,
        type: 'commission.due',
        taskId: null,
        title: `Comissões a pagar hoje: ${brl(total)} de ${sellers.size} ${sellers.size === 1 ? 'pessoa' : 'pessoas'}`,
        metadata: { audience: 'team', totalCents: total, count: items.length, payDate },
        dedupeKey: `commission.due:${payDate}:team`,
      })
      sent++
    })
  }

  // O que tem mais de 2 dias já foi lido.
  await database.execute(
    sql`UPDATE notifications SET read_at = created_at + interval '1 hour' WHERE organization_id = ${world.org.id} AND read_at IS NULL AND created_at < ${at(2, 0).toISOString()}::timestamptz`,
  )
  console.log(`✓ Notificações em "${world.org.name}": ${sent} avisos de comissão.`)
}

// ── 7. Segunda rede (Master + Representação) ────────────────────────────────

async function seedSecondNetwork(
  services: Services,
  supabaseUrl: string,
  serviceKey: string,
): Promise<World | null> {
  const all = await services.organizations.list()
  const existingSouth = all.find((org) => org.name === SOUTH_NAME)
  if (existingSouth) return loadWorld(services, existingSouth)

  const createOrg = new CreateRepresentationUseCase(
    services.auth,
    services.users,
    services.organizations,
    services.memberships,
    services.funnels,
  )
  const master =
    all.find((org) => org.name === MASTER_NAME) ??
    (
      await createOrg.execute({
        organizationName: MASTER_NAME,
        type: OrganizationType.MASTER,
        owner: { name: 'Master Dev', email: `master@${DOMAIN}` },
      })
    ).organization
  const masterOwner = (await services.memberships.findActiveByOrganizationId(master.id))[0]
  if (masterOwner) await setPassword(supabaseUrl, serviceKey, masterOwner.userId)

  const south = await createOrg.execute({
    organizationName: SOUTH_NAME,
    masterOrganizationId: master.id,
    owner: { name: 'Dono Sul', email: `dono.sul@${DOMAIN}` },
  })
  if (!south.owner) throw new Error('Representação Sul criada sem dono.')
  await setPassword(supabaseUrl, serviceKey, south.owner.id)
  const createMember = new CreatePlatformUserUseCase(
    services.auth,
    services.users,
    services.memberships,
  )
  for (const person of [
    { role: Role.SELLER, name: 'Vendedor Diego Sul', email: `vendedor.sul1@${DOMAIN}` },
    { role: Role.SELLER, name: 'Vendedora Elisa Sul', email: `vendedor.sul2@${DOMAIN}` },
  ]) {
    const { member } = await createMember.execute({
      organizationId: south.organization.id,
      ...person,
    })
    await setPassword(supabaseUrl, serviceKey, member.id)
  }
  console.log(`✓ Rede "${MASTER_NAME}" → "${SOUTH_NAME}" criada.`)
  await services.database
    .update(organizations)
    .set({ createdAt: at(60, 8) })
    .where(inArray(organizations.id, [master.id, south.organization.id]))
  return loadWorld(services, south.organization)
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.argv.includes('--target=dev')) {
    throw new Error('Rode com --target=dev (pnpm db:seed-dev).')
  }
  const target = loadDbTarget('dev')
  if (!target.supabaseUrl || !target.supabaseServiceKey) {
    throw new Error('apps/api/.env sem SUPABASE_URL / SUPABASE_SERVICE_KEY do dev.')
  }
  const { supabaseUrl, supabaseServiceKey } = target
  console.log(`Seed no DEV (${target.host})`)

  const database = createDatabase({ url: target.databaseUrl, ssl: 'require', maxConnections: 2 })
  const services = buildServices(database, supabaseUrl, supabaseServiceKey)

  const [clock] = await database.execute<{ now: string }>(sql`SELECT now()::text AS now`)
  if (!clock) throw new Error('Sem resposta do relógio do banco.')
  const skewMs = new Date(clock.now).getTime() - Date.now()
  console.log(`  Diferença de relógio local ↔ banco: ${skewMs} ms`)
  const machine = new TimeMachine(database, skewMs)

  // 1. Base
  const existing = (await services.organizations.list()).find((org) => org.name === ORG_NAME)
  const org = existing ?? (await seedBase(services, supabaseUrl, supabaseServiceKey))
  if (existing) console.log(`"${ORG_NAME}" já existe — completando o que falta.`)
  const world = await loadWorld(services, org)

  // 2–6. Sylo Dev
  await seedTeam(services, machine, world, 2_500_000_00)
  await seedAdministrators(services, world, ADMINISTRATORS.length)
  await seedSales(
    services,
    machine,
    world,
    {
      won: [58, 52, 46, 40, 34, 29, 24, 19, 15, 11, 8, 6, 3, 1],
      lost: [
        [50, 1],
        [42, 2],
        [33, 3],
        [25, 1],
        [14, 2],
        [7, 1],
      ],
      open: [26, 21, 17, 13, 10, 8, 6, 4, 2, 0],
      dueIn: [-6, -3, -1, 0, 1, 2, 4, 7, 10, 14],
    },
    100,
  )
  await backfillAdhesions(services, world)
  await seedChat(services, machine, world)
  await seedLeadQueue(services, world)
  await seedNotifications(services, machine, world)

  // 7. Segunda rede
  const south = await seedSecondNetwork(services, supabaseUrl, supabaseServiceKey)
  if (south) {
    await seedTeam(services, machine, south, 800_000_00)
    await seedAdministrators(services, south, 2)
    await seedSales(
      services,
      machine,
      south,
      {
        won: [27, 12, 4],
        lost: [[30, 1]],
        open: [18, 9, 5, 2, 1],
        dueIn: [-2, 0, 3, 6, 12],
      },
      400,
    )
    await seedNotifications(services, machine, south)
  }

  // Tarefas mensais "Confirmar pagamento" do Pós-venda (o mesmo que a API faz de hora em hora).
  const payments = await new GeneratePostSalePaymentTasksUseCase(services.payments).execute({
    now: NOW,
  })
  console.log(`✓ Tarefas de pagamento do Pós-venda: ${payments.created} novas.`)

  console.log(`  Logins (senha ${PASSWORD}) @${DOMAIN}:`)
  console.log('    admin (Super Admin), dono, supervisor, adm, vendedor1..3 — "Sylo Dev"')
  console.log('    master — "Sylo Master Dev"; dono.sul, vendedor.sul1..2 — "Sylo Dev Sul"')
  process.exit(0)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error)
  process.exit(1)
})
