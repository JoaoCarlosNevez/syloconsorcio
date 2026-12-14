// ILeadAdhesionRepository — port da ficha (checklist) de adesão do lead.
//
// Definido na camada Application (o consumidor define o contrato).
// Implementação concreta: packages/infrastructure/src/database/repositories/
//
// Uma ficha por lead, com uma ou mais cotas. Dados pessoais que o lead já tem
// ficam no lead — ver schema/lead-adhesions.ts.

/** Uma faixa de parcelas: da parcela `from` até a `to`, cada uma de
 * `valueCents`. Ex: 1–12 a R$ 800 e 13–200 a R$ 534,92. */
export interface InstallmentTier {
  from: number
  to: number
  valueCents: number
}

/** Máximo de faixas de parcela numa cota. */
export const MAX_INSTALLMENT_TIERS = 10

/** Dados do plano de UMA cota — uma venda pode ter várias (2 cotas em grupos
 * diferentes pra fechar o valor). Todos opcionais (vazio = null). */
export interface AdhesionQuotaFields {
  administrator: string | null
  assetValueCents: number | null
  assetCode: string | null
  planTable: string | null
  assetType: string | null
  groupCode: string | null
  /** Número da cota dentro do grupo. */
  quotaNumber: string | null
  downPaymentCents: number | null
  prepaidInstallments: number | null
  paymentMethod: string | null
  /** Dia do mês do vencimento do boleto (1–31). */
  installmentDueDay: number | null
  /** Prazo do plano em meses. */
  termMonths: number | null
  /** Parcelas em faixas, em ordem (vazio = não informado). */
  installments: InstallmentTier[]
  /** Nº do contrato/proposta na administradora. */
  contractNumber: string | null
  /** "AAAA-MM-DD". */
  contractDate: string | null
  /** "AAAA-MM-DD". */
  paymentDate: string | null
  paidAmountCents: number | null
  bidCents: number | null
  /** Lance embutido, em % do crédito (30 = 30%). */
  embeddedPercent: number | null
  ownResourcesCents: number | null
  /** Comissão do vendedor nesta cota (1.5 = 1,5%). Depois do Ganho vira a
   * comissão da cota — ver commissions/commission.use-cases.ts. */
  commissionPercent: number | null
}

/** Máximo de cotas numa venda. */
export const MAX_ADHESION_QUOTAS = 10

/** Campos editáveis da ficha — dados da venda e pessoais (uma vez por venda)
 * e as cotas, na ordem. */
export interface LeadAdhesionFields {
  sellerUserId: string | null
  birthplace: string | null
  spouseName: string | null
  phone2: string | null
  address: string | null
  zipCode: string | null
  preferredAdministrator: string | null
  contactHours: string | null
  notes: string | null
  quotas: AdhesionQuotaFields[]
}

export interface LeadAdhesionRecord extends LeadAdhesionFields {
  leadId: string
  organizationId: string
  updatedByUserId: string | null
  createdAt: Date
  updatedAt: Date
}

/** Anexos da ficha: livres, quantos quiser, cada um com o nome que o
 * usuário der. Os tipos fixos abaixo são do checklist antigo (um arquivo por
 * tipo); os anexos novos são 'other'. Os antigos sem nome aparecem com o
 * rótulo do tipo. */
export const ADHESION_DOCUMENT_KINDS = [
  'identity_document',
  'email_print',
  'proof_of_address',
  'handwritten_letter',
  'other',
] as const
export type AdhesionDocumentKind = (typeof ADHESION_DOCUMENT_KINDS)[number]

/** Nome dos anexos do checklist antigo, que não tinham nome próprio. */
export const LEGACY_DOCUMENT_LABELS: Readonly<Partial<Record<AdhesionDocumentKind, string>>> = {
  identity_document: 'Documento de identificação com foto',
  email_print: 'Print do e-mail',
  proof_of_address: 'Comprovante de residência',
  handwritten_letter: 'Carta a punho',
}

/** Tamanho máximo do nome de um anexo. */
export const ADHESION_DOCUMENT_NAME_MAX = 120

export interface LeadAdhesionDocumentRecord {
  id: string
  leadId: string
  organizationId: string
  kind: AdhesionDocumentKind
  /** Nome dado pelo usuário (ex: "RG do cônjuge"). */
  name: string
  fileName: string
  /** Caminho no bucket privado lead-documents. */
  storagePath: string
  contentType: string
  sizeBytes: number
  uploadedByUserId: string | null
  createdAt: Date
}

export interface ILeadAdhesionRepository {
  findByLead(leadId: string): Promise<LeadAdhesionRecord | null>

  /** Cria a ficha do lead ou substitui os campos da existente. */
  upsert(
    input: LeadAdhesionFields & { leadId: string; organizationId: string; updatedByUserId: string },
  ): Promise<LeadAdhesionRecord>

  listDocuments(leadId: string): Promise<LeadAdhesionDocumentRecord[]>

  /** Grava mais um anexo (não substitui os outros). */
  createDocument(
    input: Omit<LeadAdhesionDocumentRecord, 'id' | 'createdAt'>,
  ): Promise<LeadAdhesionDocumentRecord>

  /** Renomeia e devolve o anexo (null se não existir ou não for do lead). */
  renameDocument(
    leadId: string,
    documentId: string,
    name: string,
  ): Promise<LeadAdhesionDocumentRecord | null>

  /** Apaga e devolve o documento (null se não existir ou não for do lead). */
  deleteDocument(leadId: string, documentId: string): Promise<LeadAdhesionDocumentRecord | null>
}
