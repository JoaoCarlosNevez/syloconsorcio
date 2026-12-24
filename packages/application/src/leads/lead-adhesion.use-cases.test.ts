// Tests: ficha de adesão — escopo do lead, vendedor membro ativo, log.

import { DataScope, OrganizationType, Role, ValidationError } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { IActivityLogRepository } from '../ports/activity-log.repository'
import type {
  AdhesionQuotaFields,
  ILeadAdhesionRepository,
  LeadAdhesionFields,
} from '../ports/lead-adhesion.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { IMembershipRepository } from '../ports/membership.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { IStorageProvider } from '../ports/storage.provider'
import {
  DeleteAdhesionDocumentUseCase,
  GetLeadAdhesionUseCase,
  RenameAdhesionDocumentUseCase,
  SaveLeadAdhesionUseCase,
  UploadAdhesionDocumentUseCase,
} from './lead-adhesion.use-cases'

const MEMBERSHIP: MembershipContext = {
  organizationId: 'org-01',
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Sylo',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  role: Role.MANAGER,
  dataScope: DataScope.REPRESENTATION,
  permissions: [],
}

const LEAD = { id: 'lead-01', organizationId: 'org-01', name: 'Maria' } as LeadRecord

const EMPTY_QUOTA: AdhesionQuotaFields = {
  administrator: null,
  assetValueCents: null,
  assetCode: null,
  planTable: null,
  assetType: null,
  groupCode: null,
  quotaNumber: null,
  downPaymentCents: null,
  prepaidInstallments: null,
  paymentMethod: null,
  installmentDueDay: null,
  termMonths: null,
  installments: [],
}

const EMPTY_FIELDS: LeadAdhesionFields = {
  sellerUserId: null,
  birthplace: null,
  spouseName: null,
  phone2: null,
  address: null,
  zipCode: null,
  preferredAdministrator: null,
  contactHours: null,
  notes: null,
  quotas: [],
}

function setup(lead: LeadRecord | null = LEAD) {
  const leadRepository = {
    findById: vi.fn().mockResolvedValue(lead),
  } as unknown as ILeadRepository
  const organizationRepository = {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
  } as unknown as IOrganizationRepository
  const membershipRepository = {
    findActiveByOrganizationId: vi.fn().mockResolvedValue([
      { userId: 'ana', status: 'ACTIVE' },
      { userId: 'saiu', status: 'SUSPENDED' },
    ]),
  } as unknown as IMembershipRepository
  const leadAdhesionRepository: ILeadAdhesionRepository = {
    findByLead: vi.fn().mockResolvedValue(null),
    upsert: vi.fn(async (input) => ({
      ...input,
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    listDocuments: vi.fn().mockResolvedValue([]),
    createDocument: vi.fn(async (input) => ({ ...input, id: 'doc-new', createdAt: new Date() })),
    renameDocument: vi.fn().mockResolvedValue(null),
    deleteDocument: vi.fn().mockResolvedValue(null),
  }
  const storage: IStorageProvider = {
    uploadPublicFile: vi.fn(),
    deleteFolderFiles: vi.fn(),
    uploadPrivateFile: vi.fn().mockResolvedValue(undefined),
    copyFile: vi.fn().mockResolvedValue(undefined),
    downloadPrivateFile: vi.fn(),
    createSignedUrl: vi.fn(),
    deleteFiles: vi.fn().mockResolvedValue(undefined),
  }
  const activityLog: IActivityLogRepository = { record: vi.fn(), list: vi.fn() }
  return {
    get: new GetLeadAdhesionUseCase(leadRepository, organizationRepository, leadAdhesionRepository),
    save: new SaveLeadAdhesionUseCase(
      leadRepository,
      organizationRepository,
      membershipRepository,
      leadAdhesionRepository,
      activityLog,
    ),
    upload: new UploadAdhesionDocumentUseCase(
      leadRepository,
      organizationRepository,
      leadAdhesionRepository,
      storage,
      activityLog,
    ),
    rename: new RenameAdhesionDocumentUseCase(
      leadRepository,
      organizationRepository,
      leadAdhesionRepository,
      activityLog,
    ),
    remove: new DeleteAdhesionDocumentUseCase(
      leadRepository,
      organizationRepository,
      leadAdhesionRepository,
      storage,
      activityLog,
    ),
    leadAdhesionRepository,
    storage,
    activityLog,
  }
}

const access = { leadId: 'lead-01', userId: 'user-01', membership: MEMBERSHIP }

describe('lead adhesion', () => {
  it('returns null for a lead outside the scope', async () => {
    const { get, save, leadAdhesionRepository } = setup(null)

    expect(await get.execute(access)).toBeNull()
    expect(await save.execute({ ...access, fields: EMPTY_FIELDS })).toBeNull()
    expect(leadAdhesionRepository.upsert).not.toHaveBeenCalled()
  })

  it('returns no adhesion yet for a lead without one', async () => {
    const { get } = setup()

    expect(await get.execute(access)).toEqual({ adhesion: null })
  })

  it('saves the fields in the lead organization and logs how many were filled', async () => {
    const { save, leadAdhesionRepository, activityLog } = setup()

    await save.execute({
      ...access,
      fields: {
        ...EMPTY_FIELDS,
        sellerUserId: 'ana',
        quotas: [
          { ...EMPTY_QUOTA, administrator: 'Porto Seguro' },
          { ...EMPTY_QUOTA, groupCode: '5678' },
        ],
      },
    })

    expect(leadAdhesionRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        leadId: 'lead-01',
        organizationId: 'org-01',
        updatedByUserId: 'user-01',
        sellerUserId: 'ana',
        quotas: [
          expect.objectContaining({ administrator: 'Porto Seguro' }),
          expect.objectContaining({ groupCode: '5678' }),
        ],
      }),
    )
    expect(activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'lead.adhesion_updated',
        metadata: { filledFields: 3, quotaCount: 2 },
      }),
    )
  })

  it('logs one history entry per editing session (autosave saves on every pause)', async () => {
    const { save, leadAdhesionRepository, activityLog } = setup()
    vi.mocked(leadAdhesionRepository.findByLead).mockResolvedValue({
      ...EMPTY_FIELDS,
      leadId: 'lead-01',
      organizationId: 'org-01',
      updatedByUserId: 'user-01',
      createdAt: new Date(Date.now() - 60 * 60_000),
      updatedAt: new Date(Date.now() - 2 * 60_000),
    })

    await save.execute({ ...access, fields: EMPTY_FIELDS })

    expect(leadAdhesionRepository.upsert).toHaveBeenCalled()
    expect(activityLog.record).not.toHaveBeenCalled()
  })

  it('rejects a seller who is not an active member', async () => {
    const { save, leadAdhesionRepository } = setup()

    for (const sellerUserId of ['saiu', 'estranho']) {
      await expect(
        save.execute({ ...access, fields: { ...EMPTY_FIELDS, sellerUserId } }),
      ).rejects.toThrow(ValidationError)
    }
    expect(leadAdhesionRepository.upsert).not.toHaveBeenCalled()
  })
})

describe('adhesion documents', () => {
  const file = {
    name: 'RG do cônjuge',
    fileName: 'IMG_0042.png',
    contentType: 'image/png',
    data: Buffer.from('png'),
  }

  it('stores the file in the private bucket inside the lead folder, with its name', async () => {
    const { upload, storage, activityLog } = setup()

    const document = await upload.execute({ ...access, ...file })

    expect(document).toMatchObject({ kind: 'other', name: 'RG do cônjuge' })
    const [call] = vi.mocked(storage.uploadPrivateFile).mock.calls
    expect(call?.[0].bucket).toBe('lead-documents')
    expect(call?.[0].path).toMatch(/^org-01\/lead-01\/doc-\d+-[a-z0-9]+\.png$/)
    expect(activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'lead.document_uploaded',
        metadata: { kind: 'other', name: 'RG do cônjuge' },
      }),
    )
  })

  it('adds files without replacing the others', async () => {
    const { upload, storage, leadAdhesionRepository } = setup()

    await upload.execute({ ...access, ...file })
    await upload.execute({ ...access, ...file, name: 'Comprovante de residência' })

    expect(leadAdhesionRepository.createDocument).toHaveBeenCalledTimes(2)
    expect(storage.deleteFiles).not.toHaveBeenCalled()
  })

  it('names the file after the file name when no name is given', async () => {
    const { upload } = setup()

    expect(await upload.execute({ ...access, ...file, name: '  ' })).toMatchObject({
      name: 'IMG_0042',
    })
  })

  it('an old app sending a checklist kind gets that kind label as the name', async () => {
    const { upload } = setup()

    expect(
      await upload.execute({ ...access, ...file, name: undefined, kind: 'proof_of_address' }),
    ).toMatchObject({ kind: 'proof_of_address', name: 'Comprovante de residência' })
  })

  it('rejects unsupported types and oversized files', async () => {
    const { upload, storage } = setup()

    await expect(
      upload.execute({ ...access, ...file, contentType: 'text/html' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      upload.execute({ ...access, ...file, data: Buffer.alloc(10 * 1024 * 1024 + 1) }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled()
  })

  it('does not upload for a lead outside the scope', async () => {
    const { upload, storage } = setup(null)

    expect(await upload.execute({ ...access, ...file })).toBeNull()
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled()
  })

  it('deletes the uploaded file when saving the record fails', async () => {
    const { upload, storage, leadAdhesionRepository } = setup()
    vi.mocked(leadAdhesionRepository.createDocument).mockRejectedValueOnce(new Error('db down'))

    await expect(upload.execute({ ...access, ...file })).rejects.toThrow('db down')
    expect(storage.deleteFiles).toHaveBeenCalledTimes(1)
  })

  it('renames a file of the lead and logs it', async () => {
    const { rename, leadAdhesionRepository, activityLog } = setup()
    vi.mocked(leadAdhesionRepository.renameDocument).mockImplementationOnce(
      async (leadId, id, name) => ({
        id,
        leadId,
        organizationId: 'org-01',
        kind: 'other',
        name,
        fileName: 'a.pdf',
        storagePath: 'org-01/lead-01/a.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1,
        uploadedByUserId: null,
        createdAt: new Date(),
      }),
    )

    expect(
      await rename.execute({ ...access, documentId: 'doc-1', name: '  Contrato   social ' }),
    ).toMatchObject({ name: 'Contrato social' })
    expect(leadAdhesionRepository.renameDocument).toHaveBeenCalledWith(
      'lead-01',
      'doc-1',
      'Contrato social',
    )
    expect(activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'lead.document_renamed' }),
    )
  })

  it('rejects an empty name and returns null for a file that is not from the lead', async () => {
    const { rename } = setup()

    await expect(
      rename.execute({ ...access, documentId: 'doc-1', name: '   ' }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(await rename.execute({ ...access, documentId: 'doc-x', name: 'RG' })).toBeNull()
  })

  it('returns false when deleting a document that is not from the lead', async () => {
    const { remove, storage } = setup()

    expect(await remove.execute({ ...access, documentId: 'doc-x' })).toBe(false)
    expect(storage.deleteFiles).not.toHaveBeenCalled()
  })
})
