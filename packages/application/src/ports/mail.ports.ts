// Port do envio de e-mail pelo próprio CRM (remetente do domínio da
// plataforma, ex: fichas@sylocrm.com.br).
//
// Implementação concreta: packages/infrastructure/src/mail/ (Resend).

export interface MailAttachment {
  filename: string
  contentType: string
  data: Buffer
}

export interface OutgoingMail {
  /** Nome que aparece no remetente (ex: "Ana Souza via SyloCRM"). O endereço
   * é fixo na infraestrutura, porque precisa ser de um domínio verificado. */
  fromName: string
  to: string[]
  cc: string[]
  /** Respostas vão pra cá (o e-mail do vendedor), não pro endereço do CRM. */
  replyTo: string | null
  subject: string
  text: string
  attachments: MailAttachment[]
}

export interface IMailSender {
  /** Endereço de onde os e-mails saem — mostrado na confirmação do envio. */
  readonly fromAddress: string
  send(mail: OutgoingMail): Promise<void>
}
