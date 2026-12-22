// Chamadas HTTP de organizações — painel de Administração do Super Admin.
// Espelha apps/api/src/routes/organizations.route.ts.

import { apiClient } from './api-client'
import type { TeamMember } from './team-api'

export interface OrganizationBranding {
  iconUrl?: string
  /** Cor secundária White Label (#RRGGBB). */
  secondaryColor?: string
}

export interface Organization {
  id: string
  name: string
  type: 'INCORPORADORA' | 'MASTER' | 'REPRESENTACAO'
  parentOrganizationId: string | null
  /** Só organizações White Label podem definir um ícone próprio (branding.iconUrl). */
  isWhiteLabel: boolean
  /** Plano base: só o ADM. Opcional enquanto a API antiga ainda responde. */
  isBasePlan?: boolean
  branding: OrganizationBranding | null
  cnpj: string | null
  phone: string | null
  website: string | null
  /** Tipos de crédito/segmento configurados — usado pra popular o Segmento na criação de lead. */
  leadSegments: string[]
  /** Origens de lead configuradas — usado pra popular a Origem na criação de lead. */
  leadSources: string[]
  /** Tags configuradas (ex: "Quente", "Frio") — usadas no editor de tags do
   * lead e no filtro "Todas as tags" do Kanban. */
  leadTags: string[]
  /** Motivos de perda do modal de Perdido (lista fixa do Dono). "Outro" com
   * texto livre é sempre oferecido à parte e nunca vem aqui. Opcional
   * enquanto a API antiga (sem o campo) ainda responde. */
  lostReasons?: string[]
  /** Meta de vendas mensal da organização, em centavos de crédito. null = sem meta. */
  salesGoalCents: number | null
  /** E-mails da equipe em cópia em toda ficha enviada pra administradora.
   * Opcional enquanto a API antiga (sem o campo) ainda responde. */
  adhesionCcEmails?: string[]
  /** ISO — arquivada pelo Super Admin (ninguém entra; nada foi apagado). null = ativa. */
  archivedAt?: string | null
}

/** Dono opcional: nome e e-mail juntos, ou nenhum dos dois (só a organização). */
export interface CreateRepresentationPayload {
  organizationName: string
  /** Padrão: REPRESENTACAO. */
  type?: 'REPRESENTACAO' | 'MASTER' | 'INCORPORADORA'
  /** Só Representação: o Master dela (ausente/null = independente). */
  /** Master: a Diretoria à qual ele pertence. */
  diretoriaOrganizationId?: string | null
  masterOrganizationId?: string | null
  ownerName?: string
  ownerEmail?: string
}

export interface CreateRepresentationResult {
  organization: Organization
  /** null quando a organização foi criada sem dono. */
  owner: { id: string; email: string; temporaryPassword: string } | null
}

/** Membro de qualquer organização da plataforma — visão cross-org do Super Admin. */
export interface PlatformMember extends TeamMember {
  organizationId: string
  organizationName: string
}

export interface CreatePlatformUserPayload {
  organizationId: string
  name: string
  email: string
  role: 'ADMIN' | 'MANAGER' | 'BACKOFFICE' | 'SELLER'
}

export interface CreatePlatformUserResult {
  member: {
    id: string
    email: string
    role: 'ADMIN' | 'MANAGER' | 'BACKOFFICE' | 'SELLER'
    temporaryPassword: string
  }
}

// Rotas de plataforma — não são escopadas por organização, então nunca
// enviam X-Organization-Id (o Super Admin não precisa ser membro do alvo).

export function createRepresentation(
  payload: CreateRepresentationPayload,
): Promise<CreateRepresentationResult> {
  return apiClient.post<CreateRepresentationResult>('/organizations', payload)
}

export function listOrganizations(): Promise<{ organizations: Organization[] }> {
  return apiClient.get<{ organizations: Organization[] }>('/organizations')
}

export interface UpdateOrganizationPayload {
  name?: string
  isWhiteLabel?: boolean
  isBasePlan?: boolean
  /** Só Representação: o Master dela (null = independente). */
  /** Master: liga a uma Diretoria (null = tira da Diretoria). */
  diretoriaOrganizationId?: string | null
  masterOrganizationId?: string | null
}

export function updateOrganization(
  id: string,
  payload: UpdateOrganizationPayload,
): Promise<{ organization: Organization }> {
  return apiClient.patch<{ organization: Organization }>(`/organizations/${id}`, payload)
}

export async function uploadOrganizationIcon(
  id: string,
  file: File,
): Promise<{ organization: Organization }> {
  const formData = new FormData()
  formData.append('file', file)
  return apiClient.post<{ organization: Organization }>(`/organizations/${id}/icon`, formData)
}

/** Funil de uma organização, visto pelo Super Admin (campos da ficha). */
export interface AdminFunnel {
  id: string
  name: string
  kind: 'COMMERCIAL' | 'SALES' | 'BACKOFFICE' | 'POST_SALE'
  isActive: boolean
  adhesionHiddenFields: string[]
}

export function getOrganizationFunnels(id: string): Promise<{ funnels: AdminFunnel[] }> {
  return apiClient.get<{ funnels: AdminFunnel[] }>(`/organizations/${id}/funnels`)
}

/** Campos da ficha de adesão escondidos num funil (só o Super Admin). */
export function setFunnelAdhesionHiddenFields(
  organizationId: string,
  funnelId: string,
  hiddenFields: string[],
): Promise<{ funnel: AdminFunnel }> {
  return apiClient.patch<{ funnel: AdminFunnel }>(
    `/organizations/${organizationId}/funnels/${funnelId}/adhesion-fields`,
    { hiddenFields },
  )
}

export function getOrganizationMembers(id: string): Promise<{ members: TeamMember[] }> {
  return apiClient.get<{ members: TeamMember[] }>(`/organizations/${id}/members`)
}

/** Super Admin da plataforma — pode não estar em nenhuma organização. */
export interface PlatformAdmin {
  userId: string
  name: string | null
  email: string
  avatarUrl: string | null
}

export interface PlatformMembersResponse {
  members: PlatformMember[]
  platformAdmins: PlatformAdmin[]
}

export function listPlatformMembers(): Promise<PlatformMembersResponse> {
  return apiClient.get<PlatformMembersResponse>('/organizations/members')
}

export function createPlatformUser(
  payload: CreatePlatformUserPayload,
): Promise<CreatePlatformUserResult> {
  return apiClient.post<CreatePlatformUserResult>('/organizations/members', payload)
}

/**
 * Apaga a conta da pessoa da plataforma inteira: login (Supabase Auth) e
 * todos os vínculos com organizações. Irreversível. O registro em `users`
 * (nome/e-mail) não é apagado — ver DeletePlatformUserUseCase pro porquê.
 */
export function deletePlatformUser(userId: string): Promise<void> {
  return apiClient.delete<void>(`/organizations/members/${userId}`)
}

/** Apaga a organização inteira e tudo dela — só Super Admin. Irreversível. */
export function deleteOrganization(id: string): Promise<{ deletedUserCount: number }> {
  return apiClient.delete<{ deletedUserCount: number }>(`/organizations/${id}`)
}

/** Arquiva (archived=true) ou restaura a organização — só Super Admin. */
export function setOrganizationArchived(
  id: string,
  archived: boolean,
): Promise<{ organization: Organization }> {
  return apiClient.post<{ organization: Organization }>(
    `/organizations/${id}/${archived ? 'archive' : 'restore'}`,
    {},
  )
}
