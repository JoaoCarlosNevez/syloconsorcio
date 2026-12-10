// Dados FICTÍCIOS pro banco de DEV (pnpm db:seed-dev). Nunca roda em produção:
// exige --target=dev, e o apps/api/.env precisa declarar SYLO_ENV=development.
//
// Cria (se ainda não existir a organização "Sylo Dev"):
//   - Super Admin  admin@dev.sylocrm.com.br
//   - Representação "Sylo Dev" com Comercial, ADM e Pós-venda
//   - Dono, Supervisor, Administrativo e 3 Vendedores
//   - leads espalhados pelas etapas dos três funis, com tarefas
// Todas as senhas: 123456. E-mails @dev.sylocrm.com.br; leads @exemplo.com.

import { CreatePlatformUserUseCase, CreateRepresentationUseCase } from '@sylocrm/application'
import { Role } from '@sylocrm/domain'
import { sql } from 'drizzle-orm'
import { SupabaseAuthAdapter } from '../../auth/supabase-auth.adapter'
import { createDatabase } from '../client'
import { DrizzleFunnelRepository } from '../repositories/drizzle-funnel.repository'
import { DrizzleLeadRepository } from '../repositories/drizzle-lead.repository'
import { DrizzleMembershipRepository } from '../repositories/drizzle-membership.repository'
import { DrizzleOrganizationRepository } from '../repositories/drizzle-organization.repository'
import { DrizzleTaskRepository } from '../repositories/drizzle-task.repository'
import { DrizzleUserRepository } from '../repositories/drizzle-user.repository'
import { loadDbTarget } from './db-target'

const PASSWORD = '123456'
const ORG_NAME = 'Sylo Dev'
const DOMAIN = 'dev.sylocrm.com.br'

const FIRST_NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Hugo']
const LAST_NAMES = ['Souza', 'Lima', 'Pereira', 'Almeida', 'Costa', 'Rocha', 'Martins', 'Nunes']
const SEGMENTS = ['Imóvel', 'Automóvel', 'Moto', 'Serviços']
const SOURCES = ['Instagram', 'Indicação', 'Site', 'Evento']
const TASK_TYPES = ['Ligação', 'Reunião', 'Visita', 'Follow-up']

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
  const auth = new SupabaseAuthAdapter({ supabaseUrl, supabaseServiceKey })
  const users = new DrizzleUserRepository(database)
  const organizations = new DrizzleOrganizationRepository(database)
  const memberships = new DrizzleMembershipRepository(database)
  const funnels = new DrizzleFunnelRepository(database)
  const leads = new DrizzleLeadRepository(database)
  const tasks = new DrizzleTaskRepository(database)

  const existing = (await organizations.list()).find((org) => org.name === ORG_NAME)
  if (existing) {
    console.log(`"${ORG_NAME}" já existe — nada a fazer.`)
    process.exit(0)
  }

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
  await setPassword(supabaseUrl, supabaseServiceKey, owner.id)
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
    await setPassword(supabaseUrl, supabaseServiceKey, member.id)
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
  for (const [kind, count] of plan) {
    const funnel = byKind(kind)
    if (!funnel) continue
    for (let i = 0; i < count; i++) {
      n++
      const name = `${FIRST_NAMES[n % FIRST_NAMES.length]} ${LAST_NAMES[(n * 3) % LAST_NAMES.length]}`
      const stage = funnel.stages[i % funnel.stages.length]
      if (!stage) continue
      const seller = sellers[n % sellers.length] ?? null
      const lead = await leads.create({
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
        const due = new Date(Date.now() + ((n % 7) - 2) * 86_400_000)
        await tasks.create({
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

  console.log(
    `✓ "${ORG_NAME}" criada com ${team.length + 2} pessoas (com o Super Admin) e ${n} leads.`,
  )
  console.log(`  Logins (senha ${PASSWORD}): admin, dono, supervisor, adm, vendedor1..3 @${DOMAIN}`)
  process.exit(0)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
