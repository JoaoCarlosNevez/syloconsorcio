// IOrganizationDeletionRepository — apaga uma organização inteira (Super Admin).

export interface DeletedOrganizationData {
  /** Pessoas que ficaram sem nenhuma organização (e não são Super Admin):
   * perdem o login depois (ver DeleteOrganizationUseCase). */
  orphanUserIds: string[]
  /** Documentos de clientes (bucket privado) que saem do Storage depois. */
  documentPaths: string[]
}

export interface IOrganizationDeletionRepository {
  /** Apaga, numa transação, a organização e tudo dela: leads (com fichas,
   * propostas, comissões), tarefas, chat, avisos, funis, chaves de API,
   * histórico e vínculos. Organizações filhas (Representações de um Master,
   * Masters de uma Diretoria) ficam, só sem o vínculo. Null = não existe. */
  deleteWithData(organizationId: string): Promise<DeletedOrganizationData | null>
}
