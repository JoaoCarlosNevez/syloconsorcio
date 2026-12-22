// DeleteOrganizationUseCase — Super Admin apaga uma organização (instância)
// inteira, de qualquer tipo: Representação, Master ou Diretoria.
//
// O banco sai numa transação (ver IOrganizationDeletionRepository). Depois,
// fora dela: o ícone e os documentos de clientes saem do Storage e quem ficou
// sem nenhuma organização perde o login (DeletePlatformUserUseCase — o
// registro em users fica, pelo histórico). Quem está em outras organizações
// continua lá.
//
// A checagem de "é Super Admin" acontece na camada HTTP.

import type { IOrganizationDeletionRepository } from '../ports/organization-deletion.repository'
import {
  type IStorageProvider,
  PRIVATE_STORAGE_BUCKETS,
  STORAGE_BUCKETS,
} from '../ports/storage.provider'
import type { DeletePlatformUserUseCase } from './delete-platform-user.use-case'

export interface DeleteOrganizationInput {
  actorUserId: string
  organizationId: string
}

export interface DeleteOrganizationOutput {
  deletedUserCount: number
}

export class DeleteOrganizationUseCase {
  constructor(
    private readonly deletionRepository: IOrganizationDeletionRepository,
    private readonly storageProvider: IStorageProvider,
    private readonly deletePlatformUser: Pick<DeletePlatformUserUseCase, 'execute'>,
  ) {}

  /** null quando a organização não existe. */
  async execute(input: DeleteOrganizationInput): Promise<DeleteOrganizationOutput | null> {
    const deleted = await this.deletionRepository.deleteWithData(input.organizationId)
    if (!deleted) return null

    await this.storageProvider.deleteFolderFiles({
      bucket: STORAGE_BUCKETS.organizationIcons,
      folder: input.organizationId,
    })
    if (deleted.documentPaths.length > 0) {
      await this.storageProvider.deleteFiles({
        bucket: PRIVATE_STORAGE_BUCKETS.leadDocuments,
        paths: deleted.documentPaths,
      })
    }

    let deletedUserCount = 0
    for (const userId of deleted.orphanUserIds) {
      if (userId === input.actorUserId) continue
      await this.deletePlatformUser.execute({
        actorUserId: input.actorUserId,
        targetUserId: userId,
      })
      deletedUserCount += 1
    }
    return { deletedUserCount }
  }
}
