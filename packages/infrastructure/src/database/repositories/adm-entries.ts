// Entrada no ADM — o que os relatórios contam como venda.
//
// Um card que entra no funil ADM (kind BACKOFFICE) é uma venda: a cópia criada
// quando o lead é marcado como Ganho no Comercial (uma por cota) ou o card
// criado direto no ADM, por quem não usa o Comercial. A data é a entrada
// (created_at do card no ADM) e o valor é o do card (já por cota).
//
// Dono da venda, nesta ordem: o vendedor da ficha de adesão do card; quem
// ganhou o lead de origem (client_id); o responsável pelo card.

import { type SQL, and, eq, gte, lt, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { funnels, leadAdhesions, leads } from '../schema'

/** O lead de origem de uma cópia (o ganho no Comercial). */
export const admOriginLead = alias(leads, 'adm_origin_lead')

export const admSellerUserId = sql<
  string | null
>`coalesce(${leadAdhesions.sellerUserId}, ${admOriginLead.wonByUserId}, ${leads.assignedUserId})`

export const admValueCents = sql<number>`coalesce(${leads.valueCents}, 0)`

/** Joins que as consultas de entrada no ADM precisam (funil, ficha, origem). */
export const admJoins = {
  funnel: eq(funnels.id, leads.funnelId),
  adhesion: eq(leadAdhesions.leadId, leads.id),
  origin: eq(admOriginLead.id, leads.clientId),
} as const

/** Cards que entraram no ADM da organização em [from, to). */
export function enteredAdmConditions(organizationId: string, from: Date, to: Date): SQL[] {
  return [
    eq(leads.organizationId, organizationId),
    eq(funnels.kind, 'BACKOFFICE'),
    gte(leads.createdAt, from),
    lt(leads.createdAt, to),
  ]
}

export function enteredAdm(organizationId: string, from: Date, to: Date): SQL {
  return and(...enteredAdmConditions(organizationId, from, to)) as SQL
}
