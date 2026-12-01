// Filtro do manual por quem está logado + busca.
//
// É o equivalente ao RLS no manual: cada trecho declara (via `audience`) o
// que precisa pra ser visto, e aqui o manual é podado pra membership ativa.
// Seção ou tópico que fica vazio depois da poda some inteiro — o Vendedor
// não vê nem o título de algo que não consegue fazer.

import type {
  HelpAudience,
  HelpBlock,
  HelpOrganizationType,
  HelpRole,
  HelpSection,
  HelpStep,
  HelpTopic,
  HelpViewer,
} from './help-types'

/** Visitante sem organização (ex: conta recém-criada): só o que é geral. */
export const ANONYMOUS_VIEWER: HelpViewer = {
  permissions: [],
  role: null,
  organizationType: null,
  isPlatformAdmin: false,
}

export function viewerFromMembership(
  membership: {
    permissions: readonly string[]
    role: HelpRole
    organizationType: HelpOrganizationType
  } | null,
  isPlatformAdmin: boolean,
): HelpViewer {
  if (!membership) return { ...ANONYMOUS_VIEWER, isPlatformAdmin }
  return {
    permissions: membership.permissions,
    role: membership.role,
    organizationType: membership.organizationType,
    isPlatformAdmin,
  }
}

export function canSee(audience: HelpAudience | undefined, viewer: HelpViewer): boolean {
  if (!audience) return true
  const has = (p: string) => viewer.permissions.includes(p)
  if (audience.all && !audience.all.every(has)) return false
  if (audience.any && !audience.any.some(has)) return false
  if (audience.none?.some(has)) return false
  if (audience.roles && (viewer.role === null || !audience.roles.includes(viewer.role))) {
    return false
  }
  if (
    audience.organizationTypes &&
    (viewer.organizationType === null ||
      !audience.organizationTypes.includes(viewer.organizationType))
  ) {
    return false
  }
  if (audience.platformAdmin && !viewer.isPlatformAdmin) return false
  if (audience.anyOf && !audience.anyOf.some((option) => canSee(option, viewer))) return false
  return true
}

function filterSteps(steps: readonly HelpStep[], viewer: HelpViewer): HelpStep[] {
  return steps.filter((step) => canSee(step.audience, viewer))
}

function filterBlock(block: HelpBlock, viewer: HelpViewer): HelpBlock | null {
  if (!canSee(block.audience, viewer)) return null
  if (block.kind === 'steps') {
    const steps = filterSteps(block.steps, viewer)
    return steps.length > 0 ? { ...block, steps } : null
  }
  if (block.kind === 'list') {
    const items = filterSteps(block.items, viewer)
    return items.length > 0 ? { ...block, items } : null
  }
  return block
}

function filterTopic(topic: HelpTopic, viewer: HelpViewer): HelpTopic | null {
  if (!canSee(topic.audience, viewer)) return null
  const blocks = topic.blocks
    .map((block) => filterBlock(block, viewer))
    .filter((block): block is HelpBlock => block !== null)
  return blocks.length > 0 ? { ...topic, blocks } : null
}

/** Manual podado pro usuário: só o que ele consegue fazer. */
export function filterManual(sections: readonly HelpSection[], viewer: HelpViewer): HelpSection[] {
  const visible: HelpSection[] = []
  for (const section of sections) {
    if (!canSee(section.audience, viewer)) continue
    const topics = section.topics
      .map((topic) => filterTopic(topic, viewer))
      .filter((topic): topic is HelpTopic => topic !== null)
    if (topics.length > 0) visible.push({ ...section, topics })
  }
  return visible
}

// ── Busca ────────────────────────────────────────────────────────────────────

/** Minúsculas e sem acento — "Patente" acha "patênte", "comissao" acha "comissão". */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function blockText(block: HelpBlock): string {
  if (block.kind === 'steps') {
    return [block.title ?? '', ...block.steps.map((s) => s.text)].join(' ')
  }
  if (block.kind === 'list') {
    return [block.title ?? '', ...block.items.map((s) => s.text)].join(' ')
  }
  return block.text
}

function topicText(section: HelpSection, topic: HelpTopic): string {
  return normalizeSearch(
    [
      section.title,
      topic.title,
      ...(topic.keywords ?? []),
      ...topic.blocks.map((block) => blockText(block)),
    ].join(' '),
  )
}

/**
 * Busca no manual JÁ FILTRADO (nunca no completo — senão a busca vazaria o
 * que o papel não pode ver). Todas as palavras digitadas precisam aparecer no
 * tópico. Consulta vazia devolve o manual inteiro.
 */
export function searchManual(sections: readonly HelpSection[], query: string): HelpSection[] {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...sections]
  const result: HelpSection[] = []
  for (const section of sections) {
    const topics = section.topics.filter((topic) => {
      const haystack = topicText(section, topic)
      return words.every((word) => haystack.includes(word))
    })
    if (topics.length > 0) result.push({ ...section, topics })
  }
  return result
}

/** Troca **negrito** por segmentos — o conteúdo usa só esse realce. */
export function parseEmphasis(text: string): { text: string; strong: boolean }[] {
  const parts = text.split('**')
  return parts
    .map((part, index) => ({ text: part, strong: index % 2 === 1 }))
    .filter((part) => part.text.length > 0)
}
