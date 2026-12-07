// ResendMailSender — envia e-mail pela API do Resend, com fetch (sem SDK).
//
// O remetente é um endereço do domínio verificado no Resend (ex:
// fichas@sylocrm.com.br); o nome mostrado muda por envio ("Ana via SyloCRM").
// Docs: https://resend.com/docs/api-reference/emails/send-email

import type { IMailSender, OutgoingMail } from '@sylocrm/application'

const SEND_URL = 'https://api.resend.com/emails'
const TIMEOUT_MS = 30_000

export interface ResendConfig {
  apiKey: string
  /** Endereço do domínio verificado no Resend. */
  fromAddress: string
}

/** O payload exato que vai pro Resend — exportado pra teste. */
export function buildResendPayload(fromAddress: string, mail: OutgoingMail) {
  return {
    from: `${mail.fromName} <${fromAddress}>`,
    to: mail.to,
    ...(mail.cc.length > 0 ? { cc: mail.cc } : {}),
    ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
    subject: mail.subject,
    text: mail.text,
    ...(mail.attachments.length > 0
      ? {
          attachments: mail.attachments.map((attachment) => ({
            filename: attachment.filename,
            content: attachment.data.toString('base64'),
            content_type: attachment.contentType,
          })),
        }
      : {}),
  }
}

export class ResendMailSender implements IMailSender {
  readonly fromAddress: string

  constructor(private readonly config: ResendConfig) {
    this.fromAddress = config.fromAddress
  }

  async send(mail: OutgoingMail): Promise<void> {
    const response = await fetch(SEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildResendPayload(this.fromAddress, mail)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) {
      // O corpo do erro traz o motivo (domínio não verificado, chave inválida…).
      const detail = await response.text()
      throw new Error(`Resend respondeu ${response.status}: ${detail.slice(0, 500)}`)
    }
  }
}
