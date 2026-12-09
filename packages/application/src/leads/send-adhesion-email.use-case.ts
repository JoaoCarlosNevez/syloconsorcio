// SendAdhesionEmailUseCase — o CRM envia a ficha de adesão pra administradora.
//
// O e-mail sai do endereço da plataforma (ex: fichas@sylocrm.com.br) com o
// nome de quem enviou, a resposta vai pro e-mail dessa pessoa e ela recebe
// cópia — a conversa com a administradora continua na caixa dela, seja qual
// for o provedor. Os e-mails da equipe configurados pelo Dono em
// Configurações > Organização (adhesionCcEmails) também vão em cópia.
//
// Só pra administradora cadastrada da organização (os destinatários nunca vêm
// do cliente), do lead que o usuário enxerga, com os documentos da adesão
// anexados. Fica no histórico do lead.

import { ValidationError } from '@sylocrm/domain'
import type { MembershipContext } from '../auth/auth-context'
import { type IActivityLogRepository, NO_OP_ACTIVITY_LOG } from '../ports/activity-log.repository'
import type { IAdministratorRepository } from '../ports/administrator.repository'
import type { ILeadAdhesionRepository } from '../ports/lead-adhesion.repository'
import type { ILeadRepository } from '../ports/lead.repository'
import type { IMailSender, MailAttachment } from '../ports/mail.ports'
import type { IOrganizationRepository } from '../ports/organization.repository'
import { type IStorageProvider, PRIVATE_STORAGE_BUCKETS } from '../ports/storage.provider'
import type { IUserRepository } from '../ports/user.repository'
import { resolveLeadScope } from './lead-scope'

/** O Resend aceita até 40 MB por e-mail já em base64 (~33% maior). */
export const MAIL_MAX_ATTACHMENTS_BYTES = 28 * 1024 * 1024
const MAX_SUBJECT_LENGTH = 200
const MAX_BODY_LENGTH = 20_000

export interface SendAdhesionEmailInput {
  userId: string
  membership: MembershipContext
  leadId: string
  administratorId: string
  subject: string
  body: string
}

export type SendAdhesionEmailResult =
  | {
      ok: true
      administratorName: string
      to: string[]
      /** Quem foi em cópia: quem enviou + os e-mails da equipe configurados. */
      cc: string[]
      attachments: number
      /** Quem recebe a cópia e as respostas (o e-mail de quem enviou). */
      replyTo: string
    }
  | { ok: false; reason: 'lead_not_found' | 'administrator_not_found' }

/** Nome no remetente: "Ana Souza via SyloCRM". */
export function senderDisplayName(name: string | null | undefined): string {
  const clean = (name ?? '').replace(/["<>\r\n]/g, '').trim()
  return clean ? `${clean} via SyloCRM` : 'SyloCRM'
}

export class SendAdhesionEmailUseCase {
  constructor(
    private readonly mailSender: IMailSender,
    private readonly userRepository: Pick<IUserRepository, 'findById'>,
    private readonly leadRepository: ILeadRepository,
    private readonly organizationRepository: IOrganizationRepository,
    private readonly administrators: Pick<IAdministratorRepository, 'list'>,
    private readonly adhesions: Pick<ILeadAdhesionRepository, 'listDocuments'>,
    private readonly storage: Pick<IStorageProvider, 'downloadPrivateFile'>,
    private readonly activityLog: IActivityLogRepository = NO_OP_ACTIVITY_LOG,
  ) {}

  get fromAddress(): string {
    return this.mailSender.fromAddress
  }

  async execute(input: SendAdhesionEmailInput): Promise<SendAdhesionEmailResult> {
    const subject = input.subject.trim()
    const body = input.body.trim()
    if (!subject || subject.length > MAX_SUBJECT_LENGTH) {
      throw new ValidationError([{ field: 'subject', message: 'Assunto inválido.' }])
    }
    if (!body || body.length > MAX_BODY_LENGTH) {
      throw new ValidationError([{ field: 'body', message: 'Corpo do e-mail inválido.' }])
    }

    const scope = await resolveLeadScope(
      input.membership,
      input.userId,
      this.organizationRepository,
    )
    const lead = await this.leadRepository.findById(input.leadId, scope)
    if (!lead) return { ok: false, reason: 'lead_not_found' }

    const administrators = await this.administrators.list(input.membership.organizationId)
    const administrator = administrators.find((item) => item.id === input.administratorId)
    if (!administrator || administrator.emails.length === 0) {
      return { ok: false, reason: 'administrator_not_found' }
    }

    const sender = await this.userRepository.findById(input.userId)
    if (!sender) {
      throw new ValidationError([{ field: 'user', message: 'Usuário não encontrado.' }])
    }

    const attachments = await this.attachmentsFor(lead.id)
    const organization = await this.organizationRepository.findById(input.membership.organizationId)
    const cc = adhesionCopyRecipients(
      sender.email,
      organization?.adhesionCcEmails ?? [],
      administrator.emails,
    )

    await this.mailSender.send({
      fromName: senderDisplayName(sender.name),
      to: administrator.emails,
      cc,
      replyTo: sender.email,
      subject,
      text: body,
      attachments,
    })

    await this.activityLog.record({
      organizationId: lead.organizationId,
      actorUserId: input.userId,
      action: 'lead.adhesion_emailed',
      entityType: 'lead',
      entityId: lead.id,
      entityLabel: lead.name,
      metadata: {
        administrator: administrator.name,
        to: administrator.emails.join(', '),
        cc: cc.join(', '),
        from: this.mailSender.fromAddress,
        replyTo: sender.email,
        attachments: attachments.length,
      },
    })

    return {
      ok: true,
      administratorName: administrator.name,
      to: administrator.emails,
      cc,
      attachments: attachments.length,
      replyTo: sender.email,
    }
  }

  private async attachmentsFor(leadId: string): Promise<MailAttachment[]> {
    const documents = await this.adhesions.listDocuments(leadId)
    const attachments: MailAttachment[] = []
    let total = 0
    for (const document of documents) {
      const data = await this.storage.downloadPrivateFile({
        bucket: PRIVATE_STORAGE_BUCKETS.leadDocuments,
        path: document.storagePath,
      })
      total += data.length
      if (total > MAIL_MAX_ATTACHMENTS_BYTES) {
        throw new ValidationError([
          {
            field: 'attachments',
            message:
              'Os documentos passam do limite do e-mail (cerca de 28 MB). Envie pelo seu e-mail e anexe à mão.',
          },
        ])
      }
      attachments.push({
        filename: attachmentFileName(document.name, document.fileName),
        contentType: document.contentType,
        data,
      })
    }
    return attachments
  }
}

/** Cópia: quem enviou + os e-mails da equipe, sem repetir ninguém (nem quem
 * já está no Para — a administradora). */
export function adhesionCopyRecipients(
  senderEmail: string,
  teamEmails: string[],
  administratorEmails: string[],
): string[] {
  const seen = new Set(administratorEmails.map((email) => email.toLowerCase()))
  const cc: string[] = []
  for (const email of [senderEmail, ...teamEmails]) {
    const key = email.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    cc.push(email.trim())
  }
  return cc
}

/** "RG do cônjuge" + "IMG_0042.jpg" → "RG do cônjuge.jpg": a administradora
 * vê o nome que o vendedor deu, não o da câmera. */
export function attachmentFileName(name: string, fileName: string): string {
  const extension = /\.([A-Za-z0-9]{1,5})$/.exec(fileName)?.[1]
  const base = name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Documento'
  return extension ? `${base}.${extension.toLowerCase()}` : base
}
