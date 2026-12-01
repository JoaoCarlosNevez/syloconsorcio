// Parâmetros de rota que são UUID — validação central.
//
// Todo parâmetro chamado `id` ou terminado em `Id` (:id, :userId,
// :documentId, :proposalId…) é UUID no banco. Um valor malformado chegaria ao
// Postgres e estouraria 500 (22P02, invalid input syntax for type uuid).
// Padrão adotado: id malformado = recurso inexistente → 404 com a MESMA
// resposta de "não encontrado" da rota (não dá pra distinguir um id inválido
// de um lead que não existe). O recurso vem do trecho da URL antes do
// parâmetro (ex: /leads/:id → Lead; /leads/:id/proposals/:proposalId →
// Proposta, se só o proposalId estiver errado).
//
// Rede de segurança: se algum 22P02 ainda escapar (parâmetro com outro
// nome, query string), o handler de erro devolve 404 genérico em vez de 500.

import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface NotFoundBody {
  error: string
  code: string
  status: 404
}

const notFound = (error: string, code: string): NotFoundBody => ({ error, code, status: 404 })

/** Trecho da URL antes do parâmetro → resposta de "não encontrado" da rota. */
const NOT_FOUND_BY_SEGMENT: Readonly<Record<string, NotFoundBody>> = {
  leads: notFound('Lead não encontrado.', 'LEAD_NOT_FOUND'),
  documents: notFound('Documento não encontrado.', 'DOCUMENT_NOT_FOUND'),
  proposals: notFound('Proposta não encontrada.', 'PROPOSAL_NOT_FOUND'),
  tasks: notFound('Tarefa não encontrada.', 'TASK_NOT_FOUND'),
  commissions: notFound('Comissão não encontrada.', 'COMMISSION_NOT_FOUND'),
  conversations: notFound('Conversa não encontrada.', 'CONVERSATION_NOT_FOUND'),
  funnels: notFound('Funil não encontrado.', 'FUNNEL_NOT_FOUND'),
  administrators: notFound('Administradora não encontrada.', 'ADMINISTRATOR_NOT_FOUND'),
  'api-keys': notFound('Chave de API não encontrada.', 'API_KEY_NOT_FOUND'),
  notifications: notFound('Notificação não encontrada.', 'NOTIFICATION_NOT_FOUND'),
  'lead-offers': notFound('Oferta não encontrada.', 'OFFER_NOT_FOUND'),
  organizations: notFound('Organização não encontrada.', 'ORGANIZATION_NOT_FOUND'),
  representations: notFound('Organização não encontrada.', 'ORGANIZATION_NOT_FOUND'),
  members: notFound('Membro não encontrado.', 'MEMBER_NOT_FOUND'),
}

const GENERIC_NOT_FOUND = notFound('Não encontrado.', 'NOT_FOUND')

export function isUuidParam(name: string): boolean {
  return name === 'id' || name.endsWith('Id')
}

/** Resposta de "não encontrado" pro primeiro parâmetro UUID malformado da
 * rota; null se estão todos certos. */
export function malformedUuidParam(
  routeUrl: string,
  params: Record<string, string | undefined>,
): NotFoundBody | null {
  const segments = routeUrl.split('/')
  for (const [index, segment] of segments.entries()) {
    if (!segment.startsWith(':')) continue
    const name = segment.slice(1)
    const value = params[name]
    if (!isUuidParam(name) || value === undefined || UUID.test(value)) continue
    return NOT_FOUND_BY_SEGMENT[segments[index - 1] ?? ''] ?? GENERIC_NOT_FOUND
  }
  return null
}

/** Postgres "invalid input syntax" (uuid malformado e afins). */
function isInvalidTextRepresentation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { code?: unknown; cause?: { code?: unknown } }
  return candidate.code === '22P02' || candidate.cause?.code === '22P02'
}

export function registerUuidParamGuard(app: FastifyInstance): void {
  // preValidation: depois do roteamento (params prontos), antes da auth e do
  // handler — nada chega ao banco com um id malformado.
  app.addHook('preValidation', async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.routeOptions.url
    if (!url) return
    const body = malformedUuidParam(url, request.params as Record<string, string | undefined>)
    if (body) return reply.status(404).send(body)
  })

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (isInvalidTextRepresentation(error)) {
      request.log.warn({ err: error }, 'malformed uuid reached the database')
      return reply.status(404).send(GENERIC_NOT_FOUND)
    }
    // Qualquer outro erro segue como antes: com o status que ele carrega (o
    // 429 do rate limit é um objeto com statusCode, não um Error) ou 500.
    if (typeof error.statusCode === 'number') reply.status(error.statusCode)
    return reply.send(error)
  })
}
