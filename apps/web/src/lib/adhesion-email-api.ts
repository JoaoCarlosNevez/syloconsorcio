// Envio da ficha de adesão pelo próprio CRM (Resend). Espelha
// apps/api/src/routes/adhesion-email.route.ts.

import { apiClient } from './api-client'

export interface AdhesionEmailStatus {
  /** false = a API não tem o envio configurado (usa o mailto). */
  available: boolean
  /** Endereço de onde o e-mail sai (ex: fichas@sylocrm.com.br). */
  from: string | null
}

export interface SendAdhesionEmailPayload {
  administratorId: string
  subject: string
  body: string
}

export interface SendAdhesionEmailResult {
  ok: true
  administratorName: string
  to: string[]
  attachments: number
  /** Recebe a cópia e as respostas da administradora. */
  replyTo: string
}

export function getAdhesionEmailStatus(): Promise<AdhesionEmailStatus> {
  return apiClient.get('/integrations/email')
}

export function sendAdhesionEmail(
  organizationId: string,
  leadId: string,
  payload: SendAdhesionEmailPayload,
): Promise<SendAdhesionEmailResult> {
  return apiClient.post(`/leads/${leadId}/adhesion/email`, payload, { organizationId })
}
