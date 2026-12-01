// Mensagem da tela do lead (/m/leads/:id) quando ele não abre.
//
// A API devolve 404 tanto pro lead que não existe quanto pro que está fora do
// escopo de quem pede (GetLeadUseCase busca já filtrando pelo escopo) — de
// propósito, pra não revelar que o lead existe. Então o app não tem como saber
// se o lead "passou pra outra pessoa": a mensagem cobre os dois casos. Um id
// que nem é UUID (link cortado) é avisado como link inválido, e as outras
// falhas (rede, servidor) ganham "tentar de novo".

import { ApiError } from './api-client'

export type LeadLoadProblem = 'link_invalido' | 'nao_encontrado' | 'falha'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function leadLoadProblem(leadId: string, error: unknown): LeadLoadProblem {
  if (!UUID_RE.test(leadId)) return 'link_invalido'
  if (error instanceof ApiError && error.status === 404) return 'nao_encontrado'
  return 'falha'
}

export const LEAD_LOAD_MESSAGES: Record<LeadLoadProblem, { title: string; detail: string }> = {
  link_invalido: {
    title: 'Link inválido',
    detail: 'Este endereço não é de um lead. Confira se o link veio completo.',
  },
  nao_encontrado: {
    title: 'Lead não encontrado',
    detail:
      'Ele pode ter sido excluído ou não estar com você. Se acha que deveria ver este lead, fale com a gestão.',
  },
  falha: {
    title: 'Não deu pra abrir este lead',
    detail: 'Confira a internet e tente de novo.',
  },
}
