// Rede de uma organização de topo — as Representações que ela acompanha.
//
//   MASTER        → as Representações ligadas a ele.
//   INCORPORADORA → (a "Diretoria" na tela) as Representações de todos os
//                   Masters ligados a ela.
//   REPRESENTACAO → nenhuma (não tem rede).
//
// Cada Representação vem com o Master dela, pra Diretoria filtrar por Master.

import { OrganizationType } from '@sylocrm/domain'
import type { IOrganizationRepository, OrganizationRecord } from '../ports/organization.repository'

export interface NetworkRepresentation {
  id: string
  name: string
  masterId: string
  masterName: string
}

export interface NetworkMaster {
  id: string
  name: string
}

export interface OrganizationNetwork {
  masters: NetworkMaster[]
  representations: NetworkRepresentation[]
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pt-BR')

async function findMany(
  repository: IOrganizationRepository,
  ids: readonly string[],
): Promise<OrganizationRecord[]> {
  const found = await Promise.all(ids.map((id) => repository.findById(id)))
  return found.filter((organization): organization is OrganizationRecord => organization !== null)
}

async function representationsOf(
  repository: IOrganizationRepository,
  master: NetworkMaster,
): Promise<NetworkRepresentation[]> {
  const ids = await repository.findChildOrganizationIds(master.id)
  return (await findMany(repository, ids)).map((organization) => ({
    id: organization.id,
    name: organization.name,
    masterId: master.id,
    masterName: master.name,
  }))
}

/** Masters e Representações da rede da organização (ordenados por nome). */
export async function findOrganizationNetwork(
  repository: IOrganizationRepository,
  organizationId: string,
): Promise<OrganizationNetwork> {
  const organization = await repository.findById(organizationId)
  if (!organization) return { masters: [], representations: [] }

  let masters: NetworkMaster[] = []
  if (organization.type === OrganizationType.MASTER) {
    masters = [{ id: organization.id, name: organization.name }]
  } else if (organization.type === OrganizationType.INCORPORADORA) {
    const childIds = await repository.findChildOrganizationIds(organization.id)
    masters = (await findMany(repository, childIds))
      .filter((child) => child.type === OrganizationType.MASTER)
      .map((child) => ({ id: child.id, name: child.name }))
  }

  const representations = (
    await Promise.all(masters.map((master) => representationsOf(repository, master)))
  ).flat()
  return {
    masters: masters.sort(byName),
    representations: representations.sort(byName),
  }
}

/** Só os ids das Representações da rede. */
export async function findNetworkRepresentationIds(
  repository: IOrganizationRepository,
  organizationId: string,
): Promise<string[]> {
  const network = await findOrganizationNetwork(repository, organizationId)
  return network.representations.map((representation) => representation.id)
}
