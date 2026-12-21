import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HELP_MANUAL } from './help-content'
import {
  ANONYMOUS_VIEWER,
  canSee,
  filterManual,
  normalizeSearch,
  parseEmphasis,
  searchManual,
  viewerFromMembership,
} from './help-filter'
import {
  HELP_PERMISSIONS,
  type HelpAudience,
  type HelpBlock,
  type HelpPermission,
  type HelpRole,
  type HelpSection,
  type HelpViewer,
} from './help-types'

// ── Tabela papel × permissões ────────────────────────────────────────────────
// Espelho de apps/api/src/auth/permissions.ts (a fonte da verdade). O manual é
// escrito em cima dela:
//
// permissão            | Dono | Supervisor | Administrativo | Vendedor | Rede*
// ---------------------|------|------------|----------------|----------|--------
// lead.read            |  ✔   |     ✔      |       ✔        |    ✔     |
// lead.create          |  ✔   |     ✔      |       ✔        |    ✔     |
// lead.update          |  ✔   |     ✔      |       ✔        |    ✔     |
// lead.assign          |  ✔   |     ✔      |       ✔        |          |
// lead.delete          |  ✔   |     ✔      |                |          |
// lead.manage_lost     |  ✔   |     ✔      |                |          |
// user.invite          |  ✔   |     ✔      |                |          | Dono
// user.remove          |  ✔   |     ✔      |                |          | Dono
// team.goal_update     |  ✔   |     ✔      |                |          |
// team.tier_update     |  ✔   |     ✔      |                |          |
// team.role_update     |  ✔   |            |                |          |
// reports.read         |  ✔   |     ✔      |                |          |   ✔
// organization.update  |  ✔   |            |                |          |
// activity.read        |  ✔   |     ✔      |                |          |
// task.read/create/    |  ✔   |     ✔      |       ✔        |    ✔     |
//   update/delete      |      |            |                |          |
// task.assign          |  ✔   |     ✔      |       ✔        |          |
// integration.manage   |  ✔   |            |                |          |
// lead_queue.manage    |  ✔   |     ✔      |                |          |
// network.read         |      |            |                |          |   ✔
// network.backoffice   |      |            |                |          |  ADM
// commission.manage    |  ✔   |     ✔      |                |          |
//
// * Rede = organização Master ou Diretoria (INCORPORADORA). Todo papel recebe
//   reports.read + network.read; o Dono do Master/Diretoria também convida e
//   desativa a equipe (user.invite/remove); o ADM do Master/Diretoria
//   (BACKOFFICE) também trabalha os funis da rede (network.backoffice).

const TASKS: HelpPermission[] = ['task.read', 'task.create', 'task.update', 'task.delete']

const ROLE_PERMISSIONS: Record<HelpRole, readonly HelpPermission[]> = {
  ADMIN: HELP_PERMISSIONS.filter((p) => p !== 'network.read' && p !== 'network.backoffice'),
  MANAGER: [
    'lead.read',
    'lead.create',
    'lead.update',
    'lead.assign',
    'lead.delete',
    'lead.manage_lost',
    'reports.read',
    'activity.read',
    'user.invite',
    'user.remove',
    'team.goal_update',
    'team.tier_update',
    'lead_queue.manage',
    'commission.manage',
    ...TASKS,
    'task.assign',
  ],
  BACKOFFICE: ['lead.read', 'lead.create', 'lead.update', 'lead.assign', ...TASKS, 'task.assign'],
  SELLER: ['lead.read', 'lead.create', 'lead.update', ...TASKS],
}

const MASTER_PERMISSIONS: readonly HelpPermission[] = ['reports.read', 'network.read']

function viewer(role: HelpRole, overrides: Partial<HelpViewer> = {}): HelpViewer {
  return {
    permissions: ROLE_PERMISSIONS[role],
    role,
    organizationType: 'REPRESENTACAO',
    isPlatformAdmin: false,
    ...overrides,
  }
}

const SELLER = viewer('SELLER')
const BACKOFFICE = viewer('BACKOFFICE')
const MANAGER = viewer('MANAGER')
const OWNER = viewer('ADMIN')
const MASTER_OWNER_PERMISSIONS: readonly HelpPermission[] = [
  ...MASTER_PERMISSIONS,
  'user.invite',
  'user.remove',
]
const MASTER_BACKOFFICE_PERMISSIONS: readonly HelpPermission[] = [
  ...MASTER_PERMISSIONS,
  'network.backoffice',
]

/** Dono do Master. */
const MASTER: HelpViewer = {
  permissions: MASTER_OWNER_PERMISSIONS,
  role: 'ADMIN',
  organizationType: 'MASTER',
  isPlatformAdmin: false,
}
/** ADM do Master. */
const MASTER_ADM: HelpViewer = {
  permissions: MASTER_BACKOFFICE_PERMISSIONS,
  role: 'BACKOFFICE',
  organizationType: 'MASTER',
  isPlatformAdmin: false,
}
/** Quem só acompanha a rede no Master (outro papel). */
const MASTER_VIEWER: HelpViewer = {
  permissions: MASTER_PERMISSIONS,
  role: 'MANAGER',
  organizationType: 'MASTER',
  isPlatformAdmin: false,
}
/** Dono da Diretoria. */
const DIRETORIA: HelpViewer = { ...MASTER, organizationType: 'INCORPORADORA' }
/** ADM da Diretoria. */
const DIRETORIA_ADM: HelpViewer = { ...MASTER_ADM, organizationType: 'INCORPORADORA' }

function audiencesOf(sections: readonly HelpSection[]): HelpAudience[] {
  const out: HelpAudience[] = []
  const push = (a: HelpAudience | undefined) => {
    if (a) out.push(a)
  }
  for (const section of sections) {
    push(section.audience)
    for (const topic of section.topics) {
      push(topic.audience)
      for (const block of topic.blocks) {
        push(block.audience)
        if (block.kind === 'steps') for (const s of block.steps) push(s.audience)
        if (block.kind === 'list') for (const s of block.items) push(s.audience)
      }
    }
  }
  return out
}

function topicIds(sections: readonly HelpSection[]): string[] {
  return sections.flatMap((s) => s.topics.map((t) => `${s.id}/${t.id}`))
}

function sectionIds(sections: readonly HelpSection[]): string[] {
  return sections.map((s) => s.id)
}

/** Toda permissão citada em algum trecho visível precisa ser do usuário. */
function visiblePermissionsOutsideRole(sections: readonly HelpSection[], v: HelpViewer): string[] {
  const required = audiencesOf(sections).flatMap((a) => [...(a.all ?? [])])
  return [...new Set(required.filter((p) => !v.permissions.includes(p)))]
}

// ── canSee ───────────────────────────────────────────────────────────────────

describe('canSee', () => {
  it('libera trecho sem audience pra qualquer um, até sem organização', () => {
    expect(canSee(undefined, ANONYMOUS_VIEWER)).toBe(true)
    expect(canSee({}, SELLER)).toBe(true)
  })

  it('exige todas as permissões de `all`', () => {
    expect(canSee({ all: ['lead.read', 'lead.assign'] }, SELLER)).toBe(false)
    expect(canSee({ all: ['lead.read', 'lead.assign'] }, BACKOFFICE)).toBe(true)
  })

  it('exige ao menos uma de `any`', () => {
    expect(canSee({ any: ['lead.assign', 'commission.manage'] }, SELLER)).toBe(false)
    expect(canSee({ any: ['lead.assign', 'commission.manage'] }, BACKOFFICE)).toBe(true)
  })

  it('esconde de quem tem alguma de `none`', () => {
    expect(canSee({ none: ['commission.manage'] }, SELLER)).toBe(true)
    expect(canSee({ none: ['commission.manage'] }, MANAGER)).toBe(false)
  })

  it('filtra por papel e por tipo de organização', () => {
    expect(canSee({ roles: ['SELLER'] }, SELLER)).toBe(true)
    expect(canSee({ roles: ['SELLER'] }, OWNER)).toBe(false)
    expect(canSee({ roles: ['SELLER'] }, ANONYMOUS_VIEWER)).toBe(false)
    expect(canSee({ organizationTypes: ['MASTER'] }, MASTER)).toBe(true)
    expect(canSee({ organizationTypes: ['MASTER'] }, OWNER)).toBe(false)
  })

  it('`anyOf` libera quem casa com pelo menos uma das regras', () => {
    const sellsOrNetwork: HelpAudience = {
      anyOf: [
        { roles: ['SELLER', 'MANAGER', 'ADMIN'], none: ['network.read'] },
        { all: ['network.read'] },
      ],
    }
    expect(canSee(sellsOrNetwork, SELLER)).toBe(true)
    expect(canSee(sellsOrNetwork, MASTER)).toBe(true)
    expect(canSee(sellsOrNetwork, BACKOFFICE)).toBe(false)
    expect(canSee(sellsOrNetwork, ANONYMOUS_VIEWER)).toBe(false)
  })

  it('mostra trecho de super admin só pra ele', () => {
    expect(canSee({ platformAdmin: true }, OWNER)).toBe(false)
    expect(canSee({ platformAdmin: true }, { ...OWNER, isPlatformAdmin: true })).toBe(true)
  })
})

// ── filterManual (com um manual de exemplo) ──────────────────────────────────

const SAMPLE: HelpSection[] = [
  {
    id: 'geral',
    title: 'Geral',
    summary: '',
    icon: 'start',
    topics: [
      {
        id: 't1',
        title: 'Tópico com passos mistos',
        blocks: [
          {
            kind: 'steps',
            steps: [
              { text: 'Passo de todos' },
              { text: 'Passo de quem distribui', audience: { all: ['lead.assign'] } },
            ],
          },
          { kind: 'tip', text: 'Dica de quem vê relatórios', audience: { all: ['reports.read'] } },
        ],
      },
      {
        id: 't2',
        title: 'Tópico só de gestor',
        audience: { all: ['user.invite'] },
        blocks: [{ kind: 'paragraph', text: 'x' }],
      },
      {
        id: 't3',
        title: 'Tópico que esvazia',
        blocks: [{ kind: 'paragraph', text: 'y', audience: { all: ['lead.delete'] } }],
      },
    ],
  },
  {
    id: 'rede',
    title: 'Rede',
    summary: '',
    icon: 'network',
    audience: { all: ['network.read'] },
    topics: [{ id: 'r1', title: 'Rede', blocks: [{ kind: 'paragraph', text: 'z' }] }],
  },
]

describe('filterManual', () => {
  it('poda passos, blocos, tópicos e seções que o papel não pode ver', () => {
    const forSeller = filterManual(SAMPLE, SELLER)
    expect(sectionIds(forSeller)).toEqual(['geral'])
    expect(topicIds(forSeller)).toEqual(['geral/t1'])
    const blocks = forSeller[0]?.topics[0]?.blocks ?? []
    expect(blocks).toHaveLength(1)
    const steps = blocks[0] as Extract<HelpBlock, { kind: 'steps' }>
    expect(steps.steps.map((s) => s.text)).toEqual(['Passo de todos'])
  })

  it('mantém tudo pra quem tem as permissões', () => {
    const forOwner = filterManual(SAMPLE, OWNER)
    expect(topicIds(forOwner)).toEqual(['geral/t1', 'geral/t2', 'geral/t3'])
    expect(sectionIds(filterManual(SAMPLE, MASTER))).toEqual(['geral', 'rede'])
  })

  it('não altera o manual original', () => {
    const before = JSON.stringify(SAMPLE)
    filterManual(SAMPLE, SELLER)
    expect(JSON.stringify(SAMPLE)).toBe(before)
  })
})

// ── O manual de verdade, por papel ───────────────────────────────────────────

describe('HELP_MANUAL por papel', () => {
  const all = [SELLER, BACKOFFICE, MANAGER, OWNER, MASTER]

  it('só usa permissões que existem', () => {
    const known = new Set<string>(HELP_PERMISSIONS)
    for (const a of audiencesOf(HELP_MANUAL)) {
      for (const p of [...(a.all ?? []), ...(a.any ?? []), ...(a.none ?? [])]) {
        expect(known.has(p), `permissão desconhecida: ${p}`).toBe(true)
      }
    }
  })

  it('tem ids únicos de seção e de tópico', () => {
    const sections = sectionIds(HELP_MANUAL)
    expect(new Set(sections).size).toBe(sections.length)
    const topics = topicIds(HELP_MANUAL)
    expect(new Set(topics).size).toBe(topics.length)
  })

  it('nunca mostra um trecho que exige permissão que o papel não tem', () => {
    for (const v of all) {
      expect(visiblePermissionsOutsideRole(filterManual(HELP_MANUAL, v), v)).toEqual([])
    }
  })

  it('Vendedor: vê o próprio trabalho e nada de gestão', () => {
    const ids = topicIds(filterManual(HELP_MANUAL, SELLER))
    const sections = sectionIds(filterManual(HELP_MANUAL, SELLER))
    expect(sections).toEqual(expect.arrayContaining(['comercial', 'tarefas', 'comissoes']))
    expect(sections).toContain('patentes')
    expect(ids).not.toContain('patentes/definir-patente')
    expect(sections).not.toContain('rede')
    expect(ids).not.toContain('configuracoes/equipe')
    expect(ids).not.toContain('configuracoes/integracoes')
    expect(ids).not.toContain('configuracoes/fila')
    expect(ids).not.toContain('comercial/distribuir')
    expect(ids).not.toContain('ganho-perdido/reabrir')
    expect(ids).not.toContain('comissoes/equipe')
    expect(ids).not.toContain('comissoes/rede')
    expect(ids).toContain('comissoes/minhas')
  })

  it('Administrativo: fica no ADM — distribui lá, mas não gerencia equipe nem reabre perdidos', () => {
    const ids = topicIds(filterManual(HELP_MANUAL, BACKOFFICE))
    expect(ids).toEqual(expect.arrayContaining(['adm/ficha-adm', 'adm/operar']))
    expect(ids).not.toContain('adm/acompanhar')
    expect(ids).not.toContain('configuracoes/equipe')
    expect(ids).not.toContain('ganho-perdido/reabrir')
    // tem patente (definida pelo Dono), mas não define a de ninguém
    expect(ids).toContain('patentes/sua-patente')
    expect(ids).not.toContain('patentes/definir-patente')
  })

  it('Administrativo: vê ADM e Pós-venda, mas não Comercial, Ranking nem proposta', () => {
    const sections = sectionIds(filterManual(HELP_MANUAL, BACKOFFICE))
    expect(sections).toEqual(expect.arrayContaining(['adm', 'pos-venda']))
    for (const s of ['comercial', 'ranking', 'proposta', 'ganho-perdido']) {
      expect(sections).not.toContain(s)
    }
  })

  it('Início: o Administrativo vê o funil ADM no lugar das metas e dos números de venda', () => {
    const inicioText = (v: HelpViewer) =>
      searchManual(filterManual(HELP_MANUAL, v), '')
        .filter((s) => s.id === 'inicio')
        .flatMap((s) => s.topics)
        .flatMap((t) => t.blocks)
        .map((b) =>
          b.kind === 'steps'
            ? b.steps.map((s) => s.text).join(' ')
            : b.kind === 'list'
              ? b.items.map((s) => s.text).join(' ')
              : b.text,
        )
        .join(' ')
    const backoffice = inicioText(BACKOFFICE)
    expect(backoffice).toContain('Há mais tempo na mesma etapa')
    expect(backoffice).not.toContain('Meta Pessoal do Mês')
    expect(backoffice).not.toContain('Valor Total Ganho')
    const seller = inicioText(SELLER)
    expect(seller).toContain('Meta Pessoal do Mês')
    expect(seller).not.toContain('Há mais tempo na mesma etapa')
  })

  it('Novo Cliente no ADM: o Administrativo cadastra, o Vendedor fica só acompanhando', () => {
    const backoffice = JSON.stringify(filterManual(HELP_MANUAL, BACKOFFICE))
    expect(backoffice).toContain('+ Novo Cliente**, preencha')
    const seller = JSON.stringify(filterManual(HELP_MANUAL, SELLER))
    expect(seller).toContain('fica apagado para você')
    expect(seller).not.toContain('+ Novo Cliente**, preencha')
  })

  it('Chat: arquivar só pra mim aparece pra quem usa o chat, não pro Master', () => {
    for (const v of [SELLER, BACKOFFICE, MANAGER, OWNER]) {
      expect(topicIds(filterManual(HELP_MANUAL, v))).toContain('chat/arquivar')
    }
    expect(topicIds(filterManual(HELP_MANUAL, MASTER))).not.toContain('chat/arquivar')
  })

  it('Parcelas em faixas: quem edita lead acha pela busca; o Master não vê', () => {
    for (const v of [SELLER, BACKOFFICE, MANAGER, OWNER]) {
      const found = topicIds(searchManual(filterManual(HELP_MANUAL, v), 'parcela com outro valor'))
      expect(found).toContain('adesao/parcelas')
    }
    expect(topicIds(filterManual(HELP_MANUAL, MASTER))).not.toContain('adesao/parcelas')
  })

  it('e-mail da ficha: assunto no modelo e dados pessoais fora do corpo', () => {
    const found = searchManual(filterManual(HELP_MANUAL, SELLER), 'assunto contrato')
    expect(topicIds(found)).toContain('adesao/enviar-ficha')
    expect(JSON.stringify(found)).toContain('NOME DO CLIENTE - Nº DO CONTRATO')
  })

  it('Administrativo: não tem comissões em lugar nenhum do manual', () => {
    const forBackoffice = filterManual(HELP_MANUAL, BACKOFFICE)
    expect(sectionIds(forBackoffice)).not.toContain('comissoes')
    const ids = topicIds(forBackoffice)
    expect(ids.filter((id) => id.startsWith('comissoes/'))).toEqual([])
    expect(ids).not.toContain('faq/comissao-sem-valor')
  })

  it('Supervisor: gerencia equipe e comissões, mas não integrações', () => {
    const ids = topicIds(filterManual(HELP_MANUAL, MANAGER))
    expect(ids).toEqual(
      expect.arrayContaining([
        'configuracoes/equipe',
        'configuracoes/fila',
        'comissoes/equipe',
        'comissoes/minhas',
        'ganho-perdido/reabrir',
      ]),
    )
    expect(ids).not.toContain('configuracoes/integracoes')
    expect(ids).not.toContain('comissoes/rede')
    expect(ids).toEqual(
      expect.arrayContaining(['patentes/sua-patente', 'patentes/definir-patente']),
    )
  })

  it('Dono: vê integrações e o restante da gestão', () => {
    const ids = topicIds(filterManual(HELP_MANUAL, OWNER))
    expect(ids).toEqual(
      expect.arrayContaining(['configuracoes/integracoes', 'configuracoes/equipe']),
    )
    expect(sectionIds(filterManual(HELP_MANUAL, OWNER))).not.toContain('rede')
    // o Dono não tem patente, mas define a de todo mundo abaixo dele
    expect(ids).toContain('patentes/definir-patente')
    expect(ids).not.toContain('patentes/sua-patente')
  })

  it('Master: acompanha a rede e as comissões dela — não vê funil, tarefas nem chat', () => {
    const sections = sectionIds(filterManual(HELP_MANUAL, MASTER))
    const ids = topicIds(filterManual(HELP_MANUAL, MASTER))
    expect(sections).toContain('rede')
    expect(ids).toEqual(expect.arrayContaining(['comissoes/como-funciona', 'comissoes/rede']))
    expect(ids).not.toContain('comissoes/minhas')
    expect(ids).not.toContain('comissoes/equipe')
    expect(sections).not.toContain('patentes')
    for (const s of ['comercial', 'tarefas', 'chat', 'adm', 'pos-venda']) {
      expect(sections).not.toContain(s)
    }
  })

  it('rede: o ADM trabalha os funis da rede, o Dono monta a equipe, quem acompanha só vê', () => {
    const ids = (v: HelpViewer) => topicIds(filterManual(HELP_MANUAL, v))
    for (const adm of [MASTER_ADM, DIRETORIA_ADM]) {
      expect(ids(adm)).toContain('rede/funis-rede')
      expect(ids(adm)).not.toContain('rede/equipe-rede')
    }
    for (const owner of [MASTER, DIRETORIA]) {
      expect(ids(owner)).toContain('rede/equipe-rede')
      expect(ids(owner)).not.toContain('rede/funis-rede')
      // A equipe da Representação (patente, meta, papel) não vale na rede.
      expect(ids(owner)).not.toContain('configuracoes/equipe')
    }
    expect(ids(MASTER_VIEWER)).toContain('rede/visao-master')
    expect(ids(MASTER_VIEWER)).not.toContain('rede/funis-rede')
    expect(ids(MASTER_VIEWER)).not.toContain('rede/equipe-rede')
    for (const v of [SELLER, BACKOFFICE, MANAGER, OWNER]) {
      expect(sectionIds(filterManual(HELP_MANUAL, v))).not.toContain('rede')
    }
  })

  it('Diretoria: é rede, não Representação — sem funis, tarefas, patente nem ranking', () => {
    for (const v of [DIRETORIA, DIRETORIA_ADM]) {
      const forViewer = filterManual(HELP_MANUAL, v)
      const sections = sectionIds(forViewer)
      expect(sections).toEqual(expect.arrayContaining(['rede', 'comissoes']))
      for (const s of ['comercial', 'adm', 'pos-venda', 'tarefas', 'chat', 'patentes', 'ranking']) {
        expect(sections).not.toContain(s)
      }
      const text = JSON.stringify(forViewer)
      expect(text).not.toContain('Você é **Vendedor**')
      expect(text).not.toContain('Você é **Dono**:')
      expect(text).not.toContain('**Ranking** — o pódio')
    }
    expect(JSON.stringify(filterManual(HELP_MANUAL, DIRETORIA))).toContain(
      'Você está numa **Diretoria**',
    )
  })

  it('CPF mascarado e Termos/Privacidade aparecem pra todo mundo que usa', () => {
    for (const v of [SELLER, BACKOFFICE, MANAGER, OWNER, MASTER, DIRETORIA_ADM]) {
      expect(topicIds(filterManual(HELP_MANUAL, v))).toContain('primeiros-passos/termos')
    }
    for (const v of [SELLER, BACKOFFICE, MANAGER, OWNER]) {
      const found = searchManual(filterManual(HELP_MANUAL, v), 'cpf mascarado mostrar')
      expect(topicIds(found).length).toBeGreaterThan(0)
    }
  })

  it('quem está acima na hierarquia vê mais que quem está abaixo', () => {
    const count = (v: HelpViewer) => topicIds(filterManual(HELP_MANUAL, v)).length
    expect(count(MANAGER)).toBeGreaterThan(count(SELLER))
    expect(count(MANAGER)).toBeGreaterThan(count(BACKOFFICE))
    expect(count(OWNER)).toBeGreaterThan(count(MANAGER))
  })

  it('a busca roda no manual filtrado — não vaza tópico de outro papel', () => {
    const forSeller = filterManual(HELP_MANUAL, SELLER)
    expect(topicIds(searchManual(forSeller, 'chave de API'))).toEqual([])
    expect(topicIds(searchManual(filterManual(HELP_MANUAL, OWNER), 'chave de API'))).toContain(
      'configuracoes/integracoes',
    )
  })
})

// ── Busca e utilitários ──────────────────────────────────────────────────────

describe('searchManual', () => {
  it('ignora acento e maiúsculas e exige todas as palavras', () => {
    const forOwner = filterManual(SAMPLE, OWNER)
    expect(topicIds(searchManual(forOwner, 'TOPICO gestor'))).toEqual(['geral/t2'])
    expect(topicIds(searchManual(forOwner, 'distribui'))).toEqual(['geral/t1'])
    expect(topicIds(searchManual(forOwner, 'nada-a-ver'))).toEqual([])
  })

  it('devolve tudo com consulta vazia', () => {
    const forOwner = filterManual(SAMPLE, OWNER)
    expect(searchManual(forOwner, '   ')).toEqual(forOwner)
  })
})

describe('utilitários', () => {
  it('normalizeSearch tira acento', () => {
    expect(normalizeSearch('  Comissão Pós-venda ')).toBe('comissao pos-venda')
  })

  it('parseEmphasis separa os trechos em negrito', () => {
    expect(parseEmphasis('Clique em **Salvar** e pronto')).toEqual([
      { text: 'Clique em ', strong: false },
      { text: 'Salvar', strong: true },
      { text: ' e pronto', strong: false },
    ])
  })

  it('viewerFromMembership usa a membership ativa ou cai no visitante', () => {
    expect(viewerFromMembership(null, false)).toEqual(ANONYMOUS_VIEWER)
    expect(
      viewerFromMembership(
        { permissions: ['lead.read'], role: 'SELLER', organizationType: 'REPRESENTACAO' },
        true,
      ),
    ).toEqual({
      permissions: ['lead.read'],
      role: 'SELLER',
      organizationType: 'REPRESENTACAO',
      isPlatformAdmin: true,
    })
  })
})

// ── Sincronia com @sylocrm/domain ────────────────────────────────────────────

describe('HELP_PERMISSIONS', () => {
  it('bate com Permission em packages/domain', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const source = readFileSync(
      resolve(here, '../../../../../packages/domain/src/auth/permission.ts'),
      'utf8',
    )
    const domain = [...source.matchAll(/^\s+[A-Z_]+: '([a-z_.]+)',$/gm)].map((m) => m[1])
    expect([...domain].sort()).toEqual([...HELP_PERMISSIONS].sort())
  })
})
