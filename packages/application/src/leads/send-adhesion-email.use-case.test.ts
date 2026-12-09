// Tests: SendAdhesionEmailUseCase — o CRM envia a ficha pra administradora.

import { DataScope, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { IActivityLogRepository } from '../ports/activity-log.repository'
import type { LeadRecord } from '../ports/lead.repository'
import type { IMailSender } from '../ports/mail.ports'
import {
  MAIL_MAX_ATTACHMENTS_BYTES,
  SendAdhesionEmailUseCase,
  adhesionCopyRecipients,
  attachmentFileName,
  senderDisplayName,
} from './send-adhesion-email.use-case'

const ORG = 'org-1'
const USER = 'user-1'
const LEAD = { id: 'lead-1', organizationId: ORG, name: 'Maria' } as LeadRecord
const PORTO = {
  id: 'adm-1',
  organizationId: ORG,
  name: 'Porto',
  emails: ['cadastro@porto.com.br'],
  createdAt: new Date(),
  updatedAt: new Date(),
}
const MEMBERSHIP: MembershipContext = {
  organizationId: ORG,
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Rep',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  sectors: [],
  role: Role.BACKOFFICE,
  dataScope: DataScope.REPRESENTATION,
  permissions: [],
}

function setup(options: { documentBytes?: number; teamEmails?: string[] } = {}) {
  const mailSender: IMailSender = { fromAddress: 'fichas@sylocrm.com.br', send: vi.fn() }
  const activityLog: IActivityLogRepository = { record: vi.fn(), list: vi.fn() }
  const useCase = new SendAdhesionEmailUseCase(
    mailSender,
    {
      findById: vi.fn(async (id: string) =>
        id === USER ? ({ id: USER, email: 'ana@outlook.com', name: 'Ana Souza' } as never) : null,
      ),
    },
    { findById: vi.fn(async (id: string) => (id === LEAD.id ? LEAD : null)) } as never,
    {
      findChildOrganizationIds: vi.fn().mockResolvedValue([]),
      findById: vi.fn(async (id: string) =>
        id === ORG ? { id: ORG, adhesionCcEmails: options.teamEmails ?? [] } : null,
      ),
    } as never,
    { list: vi.fn().mockResolvedValue([PORTO]) },
    {
      listDocuments: vi.fn().mockResolvedValue([
        {
          name: 'RG / CPF',
          fileName: 'IMG_0042.JPG',
          contentType: 'image/jpeg',
          storagePath: `${ORG}/lead-1/rg.jpg`,
        },
      ]),
    },
    {
      downloadPrivateFile: vi.fn().mockResolvedValue(Buffer.alloc(options.documentBytes ?? 10, 1)),
    },
    activityLog,
  )
  return { useCase, mailSender, activityLog }
}

const SEND = {
  userId: USER,
  membership: MEMBERSHIP,
  leadId: LEAD.id,
  administratorId: PORTO.id,
  subject: 'Ficha de adesão — Maria',
  body: 'Segue a ficha.',
}

describe('SendAdhesionEmailUseCase', () => {
  it('sends to the registered administrator, replying to and copying the sender', async () => {
    const { useCase, mailSender, activityLog } = setup()
    const result = await useCase.execute(SEND)
    expect(result).toEqual({
      ok: true,
      administratorName: 'Porto',
      to: ['cadastro@porto.com.br'],
      cc: ['ana@outlook.com'],
      attachments: 1,
      replyTo: 'ana@outlook.com',
    })
    expect(mailSender.send).toHaveBeenCalledWith({
      fromName: 'Ana Souza via SyloCRM',
      to: ['cadastro@porto.com.br'],
      cc: ['ana@outlook.com'],
      replyTo: 'ana@outlook.com',
      subject: SEND.subject,
      text: SEND.body,
      attachments: [
        expect.objectContaining({ filename: 'RG - CPF.jpg', contentType: 'image/jpeg' }),
      ],
    })
    expect(activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'lead.adhesion_emailed', entityId: LEAD.id }),
    )
  })

  it('also copies the team e-mails set in the organization', async () => {
    const { useCase, mailSender } = setup({
      teamEmails: ['cadastro@rep.com.br', 'ANA@outlook.com', 'cadastro@porto.com.br'],
    })
    const result = await useCase.execute(SEND)
    expect(result).toMatchObject({ ok: true, cc: ['ana@outlook.com', 'cadastro@rep.com.br'] })
    expect(mailSender.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['cadastro@porto.com.br'],
        cc: ['ana@outlook.com', 'cadastro@rep.com.br'],
      }),
    )
  })

  it('refuses a lead out of reach or an administrator from elsewhere', async () => {
    const { useCase, mailSender } = setup()
    expect(await useCase.execute({ ...SEND, leadId: 'other' })).toEqual({
      ok: false,
      reason: 'lead_not_found',
    })
    expect(await useCase.execute({ ...SEND, administratorId: 'other' })).toEqual({
      ok: false,
      reason: 'administrator_not_found',
    })
    expect(mailSender.send).not.toHaveBeenCalled()
  })

  it('refuses an empty subject', async () => {
    const { useCase } = setup()
    await expect(useCase.execute({ ...SEND, subject: '  ' })).rejects.toThrow()
  })

  it('refuses documents over the e-mail limit', async () => {
    const { useCase, mailSender } = setup({ documentBytes: MAIL_MAX_ATTACHMENTS_BYTES + 1 })
    await expect(useCase.execute(SEND)).rejects.toThrow('limite do e-mail')
    expect(mailSender.send).not.toHaveBeenCalled()
  })
})

describe('senderDisplayName', () => {
  it('shows the name with the CRM, and strips characters that break the header', () => {
    expect(senderDisplayName('Ana Souza')).toBe('Ana Souza via SyloCRM')
    expect(senderDisplayName('Ana "<x>"\r\n')).toBe('Ana x via SyloCRM')
    expect(senderDisplayName(null)).toBe('SyloCRM')
  })
})

describe('attachmentFileName', () => {
  it('uses the attachment name with the file extension', () => {
    expect(attachmentFileName('Comprovante de residência', 'conta-luz.PDF')).toBe(
      'Comprovante de residência.pdf',
    )
    expect(attachmentFileName('RG: frente/verso', 'x.heic')).toBe('RG- frente-verso.heic')
    expect(attachmentFileName('  ', 'semextensao')).toBe('Documento')
  })
})

describe('adhesionCopyRecipients', () => {
  it('puts the sender first and skips repeats and the administrator', () => {
    expect(
      adhesionCopyRecipients(
        'ana@x.com',
        ['b@x.com', ' Ana@X.com ', 'adm@y.com', 'b@x.com'],
        ['ADM@y.com'],
      ),
    ).toEqual(['ana@x.com', 'b@x.com'])
  })
})
