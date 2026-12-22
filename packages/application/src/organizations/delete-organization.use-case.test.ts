// Tests: DeleteOrganizationUseCase — Storage e logins depois da transação.

import { describe, expect, it, vi } from 'vitest'
import type { IOrganizationDeletionRepository } from '../ports/organization-deletion.repository'
import type { IStorageProvider } from '../ports/storage.provider'
import { DeleteOrganizationUseCase } from './delete-organization.use-case'

function storage(): IStorageProvider {
  return {
    uploadPublicFile: vi.fn(),
    deleteFolderFiles: vi.fn().mockResolvedValue(undefined),
    uploadPrivateFile: vi.fn(),
    downloadPrivateFile: vi.fn(),
    createSignedUrl: vi.fn(),
    copyFile: vi.fn(),
    deleteFiles: vi.fn().mockResolvedValue(undefined),
  }
}

describe('DeleteOrganizationUseCase', () => {
  it('removes the icon, the client documents and the logins left without an organization', async () => {
    const repository: IOrganizationDeletionRepository = {
      deleteWithData: vi.fn().mockResolvedValue({
        orphanUserIds: ['user-a', 'actor'],
        documentPaths: ['org-1/lead-1/doc.pdf'],
      }),
    }
    const files = storage()
    const deletePlatformUser = { execute: vi.fn().mockResolvedValue(undefined) }
    const useCase = new DeleteOrganizationUseCase(repository, files, deletePlatformUser)

    const result = await useCase.execute({ actorUserId: 'actor', organizationId: 'org-1' })

    expect(result).toEqual({ deletedUserCount: 1 })
    expect(files.deleteFolderFiles).toHaveBeenCalledWith({
      bucket: 'organization-icons',
      folder: 'org-1',
    })
    expect(files.deleteFiles).toHaveBeenCalledWith({
      bucket: 'lead-documents',
      paths: ['org-1/lead-1/doc.pdf'],
    })
    // Quem apaga nunca perde o próprio login.
    expect(deletePlatformUser.execute).toHaveBeenCalledTimes(1)
    expect(deletePlatformUser.execute).toHaveBeenCalledWith({
      actorUserId: 'actor',
      targetUserId: 'user-a',
    })
  })

  it('returns null and touches nothing when the organization does not exist', async () => {
    const files = storage()
    const deletePlatformUser = { execute: vi.fn() }
    const useCase = new DeleteOrganizationUseCase(
      { deleteWithData: vi.fn().mockResolvedValue(null) },
      files,
      deletePlatformUser,
    )
    expect(await useCase.execute({ actorUserId: 'actor', organizationId: 'nope' })).toBeNull()
    expect(files.deleteFolderFiles).not.toHaveBeenCalled()
    expect(deletePlatformUser.execute).not.toHaveBeenCalled()
  })
})
