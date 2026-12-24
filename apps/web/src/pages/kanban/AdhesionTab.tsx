// AdhesionTab — aba "Adesão" do lead: checklist com tudo que o vendedor
// precisa pra fazer a adesão na administradora, preenchido ainda na etapa da
// venda. Dados pessoais que o lead já tem (nome, telefone, e-mail, profissão,
// renda, estado civil) são salvos no próprio lead; o resto na ficha de
// adesão. Uma venda pode ter várias cotas (ex: 2 grupos pra fechar o valor):
// os dados do plano ficam numa aba por cota; ao marcar Ganho, cada cota vira
// um card no ADM. Lógica do checklist em lib/adhesion-checklist.ts.

import { Modal, Skeleton, useToast } from '@sylocrm/ui'
import { useEffect, useRef, useState } from 'react'
import type { CardData } from '../../data/kanban-mock'
import { useAdhesionEmailStatus, useSendAdhesionEmail } from '../../hooks/useAdhesionEmail'
import { useAdministratorsQuery } from '../../hooks/useAdministrators'
import { useAutosave } from '../../hooks/useAutosave'
import { useAdhesionHiddenFields } from '../../hooks/useFunnels'
import {
  useAdhesionDocumentsQuery,
  useLeadAdhesionQuery,
  useSaveLeadAdhesion,
  useUpdateLead,
} from '../../hooks/useLeads'
import { useActiveOrganization } from '../../hooks/useOrganization'
import {
  ADHESION_ITEMS,
  type AdhesionFieldKey,
  type AdhesionForm,
  type AdhesionItem,
  type AdhesionSection,
  MAX_INSTALLMENT_TIERS,
  MAX_QUOTAS,
  PAYMENT_METHOD_OPTIONS,
  type QuotaForm,
  type QuotaItem,
  adhesionEmailText,
  adhesionFields,
  adhesionProgress,
  adhesionText,
  buildAdhesionForm,
  emptyQuota,
  formatPercentInput,
  formatZipCode,
  isCommissionLocked,
  isFilled,
  isQuotaFilled,
  leadChanges,
  parsePercent,
  quotaInstallmentTiers,
  shownAdhesionItems,
  shownQuotaItems,
  withQuotaAdded,
  withQuotaRemoved,
  withTermMonths,
  withTierAdded,
  withTierChanged,
  withTierRemoved,
} from '../../lib/adhesion-checklist'
import { clearAdhesionDraft, readAdhesionDraft, writeAdhesionDraft } from '../../lib/adhesion-draft'
import { adhesionEmailContent, buildAdhesionEmail } from '../../lib/adhesion-email'
import { type Administrator, findAdministrator } from '../../lib/administrators-api'
import { canManageCommissions } from '../../lib/commissions-api'
import {
  formatBRL,
  formatMoneyInput,
  formatPhoneBR,
  parseValueToCents,
} from '../../lib/lead-adapters'
import type { LeadProposal } from '../../lib/leads-api'
import type { TeamMember } from '../../lib/team-api'
import { lookupZipCode } from '../../lib/zip-code'
import { AdhesionDocuments } from './AdhesionDocuments'
import styles from './AdhesionTab.module.css'

const MARITAL_STATUS_OPTIONS = [
  'Solteiro(a)',
  'Casado(a)',
  'Divorciado(a)',
  'Viúvo(a)',
  'União Estável',
]

const SECTIONS: { key: AdhesionSection; title: string }[] = [
  { key: 'pessoais', title: 'Dados pessoais' },
  { key: 'preferencias', title: 'Preferências' },
]

const MONEY_KEYS: ReadonlySet<string> = new Set([
  'assetValue',
  'downPayment',
  'income',
  'paidAmount',
  'bid',
  'ownResources',
])
const DATE_QUOTA_KEYS: ReadonlySet<string> = new Set(['contractDate', 'paymentDate'])
const PHONE_KEYS: ReadonlySet<string> = new Set(['phone', 'phone2'])

const QUOTA_PLACEHOLDER: Partial<Record<keyof QuotaForm, string>> = {
  administrator: 'Ex: Porto Seguro, Embracon…',
  assetCode: 'Código na tabela da administradora',
  planTable: 'Ex: Imóvel Plano Leve 200',
  groupCode: 'Ex: 1234',
  quotaNumber: 'Ex: 0123',
  prepaidInstallments: 'Quantidade',
  installmentDueDay: 'Ex: 10 (todo dia 10)',
  termMonths: 'Ex: 200',
  contractNumber: 'Ex: 202602072',
  embeddedPercent: 'Ex: 30',
  commissionPercent: 'Ex: 1,5',
}

const PLACEHOLDER: Partial<Record<AdhesionFieldKey, string>> = {
  birthplace: 'Cidade/UF',
  address: 'Rua, número, complemento, bairro, cidade/UF',
  zipCode: '00000-000',
  preferredAdministrator: 'Se o cliente preferir alguma',
  contactHours: 'Ex: dias úteis depois das 18h',
}

function CheckIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

/** Sugestões do campo "Administradora" (Configurações → Administradoras). */
const ADMINISTRATORS_LIST_ID = 'adhesion-administrators'

function MailIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

export function AdhesionTab({
  organizationId,
  organizationName,
  card,
  members,
  segments,
  latestProposal,
}: {
  organizationId: string | null
  organizationName: string
  card: CardData
  members: TeamMember[]
  segments: string[]
  latestProposal: LeadProposal | null
}) {
  const { data, isLoading } = useLeadAdhesionQuery(organizationId, card.id)
  const documentsQuery = useAdhesionDocumentsQuery(organizationId, card.id)
  const saveAdhesion = useSaveLeadAdhesion(organizationId, card.id)
  const updateLead = useUpdateLead(organizationId)
  const { toast } = useToast()
  const { membership } = useActiveOrganization()
  const canManageCommission = canManageCommissions(membership)
  const [form, setForm] = useState<AdhesionForm | null>(null)
  const [dirty, setDirty] = useState(false)
  // Sobe a cada edição do usuário: dispara o autosave e o rascunho local.
  const [editVersion, setEditVersion] = useState(0)
  const versionRef = useRef(0)
  const dirtyRef = useRef(false)
  dirtyRef.current = dirty
  const savingRef = useRef(false)
  const queuedRef = useRef(false)
  const autosaveErrorShownRef = useRef(false)
  const initializedForRef = useRef<string | null>(null)
  const autosaveRef = useRef<() => void>(() => {})
  useAutosave(editVersion, () => autosaveRef.current())
  const [activeQuota, setActiveQuota] = useState(0)
  // Campos que o Super Admin escondeu neste funil: somem da ficha e do texto.
  const hiddenFields = useAdhesionHiddenFields(organizationId, card.funnelId)
  const administratorsQuery = useAdministratorsQuery(organizationId)
  const administrators = administratorsQuery.data?.items ?? []
  const emailStatus = useAdhesionEmailStatus()
  const sendEmail = useSendAdhesionEmail(organizationId, card.id)
  const [confirmingSend, setConfirmingSend] = useState<Administrator | null>(null)

  // Monta o formulário quando a ficha chega (e de novo se trocar de lead).
  // De propósito NÃO depende de card/latestProposal: eles mudam a cada
  // refetch do lead e remontar apagaria o que a pessoa está digitando.
  // biome-ignore lint/correctness/useExhaustiveDependencies: ver comentário acima
  useEffect(() => {
    if (!data) return
    if (initializedForRef.current === card.id) {
      // Refetch depois de salvar: só remonta se não tem nada por salvar
      // (senão apagaria o que a pessoa digitou durante o autosave).
      if (!dirtyRef.current && !savingRef.current) {
        setForm(buildAdhesionForm(card, data.adhesion, latestProposal))
      }
      return
    }
    initializedForRef.current = card.id
    setActiveQuota(0)
    // Recarregou a página no meio da edição: volta o rascunho e salva.
    const draft = organizationId ? readAdhesionDraft(organizationId, card.id) : null
    if (draft) {
      setForm(draft)
      setDirty(true)
      versionRef.current += 1
      setEditVersion(versionRef.current)
      return
    }
    setForm(buildAdhesionForm(card, data.adhesion, latestProposal))
    // Sem ficha salva, as sugestões (vendedor, valor, tabela…) ainda não
    // estão gravadas — o botão já começa liberado (o autosave só salva
    // depois que a pessoa mexer em algo).
    setDirty(data.adhesion === null)
  }, [data, card.id])

  // Rascunho local a cada edição: recarregar a página não perde nada.
  useEffect(() => {
    if (editVersion === 0 || !dirty || !form || !organizationId) return
    writeAdhesionDraft(organizationId, card.id, form)
  }, [editVersion, dirty, form, organizationId, card.id])

  if (isLoading || !form) {
    return (
      <div className={styles.loading}>
        <Skeleton width="40%" height={16} />
        <Skeleton width="100%" height={8} />
        <Skeleton width="100%" height={220} />
      </div>
    )
  }

  const progress = adhesionProgress(form, hiddenFields)
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const activeMembers = members.filter((m) => m.status === 'ACTIVE')
  const sellerName =
    activeMembers.find((m) => m.userId === form.sellerUserId)?.name ??
    members.find((m) => m.userId === form.sellerUserId)?.email ??
    null
  const quota = form.quotas[activeQuota] ?? form.quotas[0] ?? emptyQuota()
  const typeOptions = [...new Set([...segments, quota.assetType].filter(Boolean))]
  const isSaving = saveAdhesion.isPending || updateLead.isPending

  function markEdited() {
    setDirty(true)
    versionRef.current += 1
    setEditVersion(versionRef.current)
  }

  function update(key: AdhesionFieldKey, raw: string) {
    let value = raw
    if (MONEY_KEYS.has(key)) value = formatMoneyInput(raw)
    else if (PHONE_KEYS.has(key)) value = formatPhoneBR(raw)
    else if (key === 'zipCode') value = formatZipCode(raw)
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev))
    markEdited()
    if (key === 'zipCode' && value.replace(/\D/g, '').length === 8) void fillAddress(value)
  }

  function changeQuota(change: (quota: QuotaForm) => QuotaForm) {
    setForm((prev) =>
      prev
        ? { ...prev, quotas: prev.quotas.map((q, i) => (i === activeQuota ? change(q) : q)) }
        : prev,
    )
    markEdited()
  }

  function updateQuota(key: Exclude<keyof QuotaForm, 'installments'>, raw: string) {
    if (key === 'termMonths') {
      changeQuota((q) => withTermMonths(q, raw))
      return
    }
    let value = raw
    if (MONEY_KEYS.has(key)) value = formatMoneyInput(raw)
    else if (key === 'commissionPercent' || key === 'embeddedPercent') {
      value = formatPercentInput(raw)
    } else if (key === 'prepaidInstallments') value = raw.replace(/\D/g, '').slice(0, 3)
    else if (key === 'installmentDueDay') {
      const digits = raw.replace(/\D/g, '').slice(0, 2)
      value = digits && Number(digits) > 31 ? '31' : digits
    }
    setForm((prev) =>
      prev
        ? {
            ...prev,
            quotas: prev.quotas.map((q, i) => (i === activeQuota ? { ...q, [key]: value } : q)),
          }
        : prev,
    )
    markEdited()
  }

  function addQuota() {
    setForm((prev) => {
      if (!prev || prev.quotas.length >= MAX_QUOTAS) return prev
      setActiveQuota(prev.quotas.length)
      return withQuotaAdded(prev)
    })
    markEdited()
  }

  function removeQuota(index: number) {
    setForm((prev) => (prev ? withQuotaRemoved(prev, index) : prev))
    setActiveQuota((current) => Math.max(0, current >= index ? current - 1 : current))
    markEdited()
  }

  async function fillAddress(zipCode: string) {
    try {
      const address = await lookupZipCode(zipCode)
      if (!address) {
        toast({ type: 'warning', title: 'CEP não encontrado', description: 'Confira o número.' })
        return
      }
      // Só preenche o endereço se ainda estiver vazio — não apaga o número.
      setForm((prev) => (prev && !prev.address.trim() ? { ...prev, address } : prev))
    } catch (error) {
      toast({
        type: 'warning',
        title: 'Não foi possível buscar o CEP',
        description: error instanceof Error ? error.message : undefined,
      })
    }
  }

  /** Salva a ficha. `silent` = autosave: sem toast de sucesso, e um % de
   * comissão inválido só espera a pessoa corrigir. */
  async function persist(silent: boolean) {
    if (!form) return
    if (savingRef.current) {
      queuedRef.current = true
      return
    }
    const badPercent = form.quotas.findIndex(
      (q) => q.commissionPercent.trim() !== '' && parsePercent(q.commissionPercent) === null,
    )
    if (badPercent >= 0) {
      if (silent) return
      setActiveQuota(badPercent)
      toast({
        type: 'error',
        title: 'Comissão (%) inválida',
        description: 'Informe um percentual maior que 0 e até 100 (ex: 1,5).',
      })
      return
    }
    const startVersion = versionRef.current
    savingRef.current = true
    try {
      const changes = leadChanges(form, card)
      if (Object.keys(changes).length > 0) {
        await updateLead.mutateAsync({ id: card.id, payload: changes })
      }
      await saveAdhesion.mutateAsync(adhesionFields(form))
      autosaveErrorShownRef.current = false
      if (versionRef.current === startVersion) {
        setDirty(false)
        if (organizationId) clearAdhesionDraft(organizationId, card.id)
      }
      if (silent) return
      toast({
        type: 'success',
        title: 'Ficha de adesão salva',
        description:
          progress.missing.length === 0
            ? 'Checklist completo.'
            : `Faltam ${progress.missing.length} item(ns) obrigatório(s).`,
      })
    } catch (error) {
      // No autosave avisa uma vez só (o rascunho local continua guardado).
      if (silent && autosaveErrorShownRef.current) return
      if (silent) autosaveErrorShownRef.current = true
      toast({
        type: 'error',
        title: 'Não foi possível salvar a ficha',
        description: error instanceof Error ? error.message : undefined,
      })
    } finally {
      savingRef.current = false
      // Mudou algo enquanto salvava: agenda outro autosave.
      if (queuedRef.current || versionRef.current !== startVersion) {
        queuedRef.current = false
        versionRef.current += 1
        setEditVersion(versionRef.current)
      }
    }
  }

  function handleSave() {
    void persist(false)
  }
  autosaveRef.current = () => void persist(true)

  /** A administradora cadastrada da cota (a primeira que bater); avisa se
   * não tem nenhuma. */
  function resolveAdministrator(): Administrator | null {
    if (!form) return null
    const named = form.quotas.map((q) => q.administrator.trim()).filter(Boolean)
    const target = named
      .map((name) => findAdministrator(administrators, name))
      .find((item) => item !== null)
    if (target) return target
    toast({
      type: 'error',
      title:
        named.length === 0
          ? 'Preencha a administradora da cota'
          : `"${named[0]}" não está cadastrada`,
      description:
        named.length === 0
          ? 'O e-mail vai pra administradora escolhida na cota.'
          : 'O Dono cadastra a administradora e o e-mail dela em Configurações → Administradoras.',
    })
    return null
  }

  function handleSendEmail() {
    const target = resolveAdministrator()
    if (!target) return
    // Envio pelo CRM ligado: confirma e envia pelo servidor, com os documentos.
    if (emailStatus.data?.available) {
      setConfirmingSend(target)
      return
    }
    void openMailto(target)
  }

  /** Sem envio pelo CRM: abre o programa de e-mail do usuário. */
  async function openMailto(target: Administrator) {
    if (!form) return
    const text = adhesionEmailText(form, { organizationName, sellerName }, hiddenFields)
    let copied = false
    try {
      await navigator.clipboard.writeText(text)
      copied = true
    } catch (error) {
      // Sem permissão de área de transferência o e-mail ainda abre com a ficha
      // no corpo; só avisa se a ficha não couber no link.
      console.warn('Não foi possível copiar a ficha', error)
    }
    const email = buildAdhesionEmail({
      emails: target.emails,
      form,
      organizationName,
      sellerName,
      hidden: hiddenFields,
    })
    window.location.href = email.href
    toast({
      type: email.bodyTruncated && !copied ? 'warning' : 'success',
      title: `E-mail pra ${target.name} aberto`,
      description: email.bodyTruncated
        ? copied
          ? 'A ficha é longa: cole no corpo do e-mail (já está copiada). Anexe os documentos.'
          : 'A ficha é longa demais pro link: use "Copiar ficha" e cole no e-mail.'
        : 'Anexe os documentos antes de enviar.',
    })
  }

  /** O servidor manda pelo CRM, com os anexos; a resposta vem pro usuário. */
  function sendThroughCrm(target: Administrator) {
    if (!form) return
    const content = adhesionEmailContent({
      form,
      organizationName,
      sellerName,
      hidden: hiddenFields,
    })
    sendEmail.mutate(
      { administratorId: target.id, ...content },
      {
        onSuccess: (result) => {
          setConfirmingSend(null)
          toast({
            type: 'success',
            title: `Ficha enviada pra ${result.administratorName}`,
            description: `Com ${result.attachments} documento(s). Uma cópia foi pro seu e-mail (${result.replyTo}) e a resposta da administradora chega lá.`,
          })
        },
        onError: (error) => {
          setConfirmingSend(null)
          toast({
            type: 'error',
            title: 'A ficha não foi enviada',
            description: error instanceof Error ? error.message : undefined,
          })
        },
      },
    )
  }

  async function handleCopy() {
    if (!form) return
    const text = adhesionText(form, { organizationName, sellerName }, hiddenFields)
    try {
      await navigator.clipboard.writeText(text)
      toast({
        type: 'success',
        title: 'Ficha copiada',
        description: 'Cole no portal da administradora.',
      })
    } catch (error) {
      toast({
        type: 'error',
        title: 'Não foi possível copiar',
        description: error instanceof Error ? error.message : undefined,
      })
    }
  }

  function renderInput(item: AdhesionItem) {
    if (!form) return null
    const id = `adhesion-${item.key}`
    const value = form[item.key]
    if (item.key === 'sellerUserId') {
      return (
        <select
          id={id}
          className={styles.input}
          value={value}
          onChange={(e) => update(item.key, e.target.value)}
        >
          <option value="">Selecione…</option>
          {activeMembers.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.name ?? member.email}
            </option>
          ))}
        </select>
      )
    }
    if (item.key === 'maritalStatus') {
      return (
        <select
          id={id}
          className={styles.input}
          value={value}
          onChange={(e) => update(item.key, e.target.value)}
        >
          <option value="">Selecione…</option>
          {MARITAL_STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )
    }
    if (item.key === 'notes' || item.key === 'address') {
      return (
        <textarea
          id={id}
          className={`${styles.input} ${styles.textarea}`}
          rows={item.key === 'notes' ? 3 : 2}
          placeholder={PLACEHOLDER[item.key]}
          value={value}
          onChange={(e) => update(item.key, e.target.value)}
        />
      )
    }
    return (
      <div className={MONEY_KEYS.has(item.key) ? styles.moneyWrap : undefined}>
        {MONEY_KEYS.has(item.key) && <span className={styles.moneyPrefix}>R$</span>}
        <input
          id={id}
          className={styles.input}
          inputMode={
            MONEY_KEYS.has(item.key) || item.key === 'zipCode'
              ? 'numeric'
              : PHONE_KEYS.has(item.key)
                ? 'tel'
                : item.key === 'email'
                  ? 'email'
                  : undefined
          }
          placeholder={PLACEHOLDER[item.key]}
          value={value}
          onChange={(e) => update(item.key, e.target.value)}
        />
      </div>
    )
  }

  /** Parcelas em faixas: "da 1ª à 12ª R$ 800" + "da 13ª à 200ª R$ 534,92".
   * Parcela fixa = uma faixa só. */
  function renderInstallmentsInput(id: string) {
    const invalid = quotaInstallmentTiers(quota) === null
    return (
      <>
        <div className={styles.tiers} id={id}>
          {quota.installments.map((tier, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: faixas não têm id; a ordem é a identidade
            <div key={index} className={styles.tierRow}>
              <span className={styles.tierLabel}>Da</span>
              <input
                className={`${styles.input} ${styles.tierNumber}`}
                inputMode="numeric"
                aria-label={`Faixa ${index + 1}: da parcela`}
                placeholder="1"
                value={tier.from}
                onChange={(e) =>
                  changeQuota((q) =>
                    withTierChanged(q, index, 'from', e.target.value, formatMoneyInput),
                  )
                }
              />
              <span className={styles.tierLabel}>até</span>
              <input
                className={`${styles.input} ${styles.tierNumber}`}
                inputMode="numeric"
                aria-label={`Faixa ${index + 1}: até a parcela`}
                placeholder={quota.termMonths || '200'}
                value={tier.to}
                onChange={(e) =>
                  changeQuota((q) =>
                    withTierChanged(q, index, 'to', e.target.value, formatMoneyInput),
                  )
                }
              />
              <div className={`${styles.moneyWrap} ${styles.tierValue}`}>
                <span className={styles.moneyPrefix}>R$</span>
                <input
                  className={styles.input}
                  inputMode="numeric"
                  aria-label={`Faixa ${index + 1}: valor da parcela`}
                  placeholder="0,00"
                  value={tier.value}
                  onChange={(e) =>
                    changeQuota((q) =>
                      withTierChanged(q, index, 'value', e.target.value, formatMoneyInput),
                    )
                  }
                />
              </div>
              {quota.installments.length > 1 && (
                <button
                  type="button"
                  className={styles.tierRemove}
                  aria-label={`Remover faixa ${index + 1}`}
                  onClick={() => changeQuota((q) => withTierRemoved(q, index))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
        {quota.installments.length < MAX_INSTALLMENT_TIERS && (
          <button
            type="button"
            className={styles.tierAdd}
            onClick={() => changeQuota(withTierAdded)}
          >
            + Parcela com outro valor
          </button>
        )}
        <span className={invalid ? styles.fieldHintError : styles.fieldHint}>
          {invalid
            ? 'Confira as faixas: em ordem, sem pular nem repetir parcela, com valor.'
            : 'Ex: da 1ª à 12ª R$ 800,00 e da 13ª à 200ª R$ 534,92.'}
        </span>
      </>
    )
  }

  function renderQuotaInput(item: QuotaItem) {
    const id = `adhesion-quota-${item.key}`
    if (item.key === 'installments') return renderInstallmentsInput(id)
    const key = item.key
    const value = quota[key]
    const select = (options: string[]) => (
      <select
        id={id}
        className={styles.input}
        value={value}
        onChange={(e) => updateQuota(key, e.target.value)}
      >
        <option value="">Selecione…</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    )
    if (item.key === 'paymentMethod') {
      return select([...new Set([...PAYMENT_METHOD_OPTIONS, value].filter(Boolean))])
    }
    if (item.key === 'assetType') return select(typeOptions)
    if (item.key === 'commissionPercent') return renderCommissionInput(id, value)
    if (DATE_QUOTA_KEYS.has(key)) {
      return (
        <input
          id={id}
          type="date"
          className={styles.input}
          value={value}
          onChange={(e) => updateQuota(key, e.target.value)}
        />
      )
    }
    if (key === 'embeddedPercent') {
      return (
        <div className={styles.percentWrap}>
          <input
            id={id}
            className={styles.input}
            inputMode="decimal"
            placeholder={QUOTA_PLACEHOLDER.embeddedPercent}
            value={value}
            onChange={(e) => updateQuota(key, e.target.value)}
          />
          <span className={styles.percentSuffix} aria-hidden="true">
            %
          </span>
        </div>
      )
    }
    return (
      <div className={MONEY_KEYS.has(item.key) ? styles.moneyWrap : undefined}>
        {MONEY_KEYS.has(item.key) && <span className={styles.moneyPrefix}>R$</span>}
        <input
          id={id}
          className={styles.input}
          inputMode={
            MONEY_KEYS.has(item.key) ||
            item.key === 'prepaidInstallments' ||
            item.key === 'installmentDueDay' ||
            item.key === 'termMonths'
              ? 'numeric'
              : undefined
          }
          placeholder={QUOTA_PLACEHOLDER[item.key]}
          list={item.key === 'administrator' ? ADMINISTRATORS_LIST_ID : undefined}
          value={value}
          onChange={(e) => updateQuota(key, e.target.value)}
        />
      </div>
    )
  }

  /** Comissão (%) da cota: o vendedor preenche, o Dono ou o Supervisor confirma.
   * Confirmada, só eles alteram (a API também barra). */
  function renderCommissionInput(id: string, value: string) {
    const locked = isCommissionLocked(quota, canManageCommission)
    const parsed = parsePercent(value)
    const invalid = value.trim() !== '' && parsed === null
    const creditCents = quota.assetValue.trim() ? parseValueToCents(quota.assetValue) : null
    const estimate =
      parsed !== null && creditCents ? Math.round((creditCents * parsed) / 100) : null
    const confirmed = quota.commissionConfirmedAt !== ''
    const hint = invalid
      ? 'Informe um % maior que 0 e até 100.'
      : locked
        ? 'Já confirmada — só o Dono ou o Supervisor pode alterar.'
        : confirmed
          ? 'Já confirmada — alterar aqui atualiza a comissão.'
          : estimate !== null
            ? `Previsão: R$ ${formatBRL(estimate)}, sujeita à confirmação.`
            : 'Você informa; o Dono ou o Supervisor confirma.'
    return (
      <>
        <div className={styles.percentWrap}>
          <input
            id={id}
            className={styles.input}
            inputMode="decimal"
            placeholder={QUOTA_PLACEHOLDER.commissionPercent}
            value={value}
            disabled={locked}
            aria-invalid={invalid}
            aria-describedby={`${id}-hint`}
            onChange={(e) => updateQuota('commissionPercent', e.target.value)}
          />
          <span className={styles.percentSuffix} aria-hidden="true">
            %
          </span>
        </div>
        <span id={`${id}-hint`} className={invalid ? styles.fieldHintError : styles.fieldHint}>
          {hint}
        </span>
      </>
    )
  }

  function fieldLabel(htmlFor: string, label: string, filled: boolean, required: boolean) {
    return (
      <label htmlFor={htmlFor} className={styles.label}>
        <span
          className={
            filled ? styles.checkDone : required ? styles.checkMissing : styles.checkOptional
          }
          aria-hidden="true"
        >
          {filled && <CheckIcon />}
        </span>
        {label}
        {!required && <span className={styles.optional}>(opcional)</span>}
      </label>
    )
  }

  const quotaTotalCents = form.quotas.reduce(
    (sum, q) => sum + (q.assetValue.trim() ? (parseValueToCents(q.assetValue) ?? 0) : 0),
    0,
  )

  return (
    <div className={styles.tab}>
      <div className={styles.progressCard}>
        <div className={styles.progressHeader}>
          <div>
            <span className={styles.progressTitle}>Checklist da adesão</span>
            <span className={styles.progressCount}>
              {progress.done} de {progress.total} obrigatórios
            </span>
          </div>
          <span className={percent === 100 ? styles.badgeDone : styles.badgePending}>
            {percent === 100 ? 'Pronto pra adesão' : `${percent}%`}
          </span>
        </div>
        <div className={styles.track}>
          <div className={styles.fill} style={{ width: `${percent}%` }} />
        </div>
        {progress.missing.length > 0 && (
          <p className={styles.missing}>Falta: {progress.missing.join(', ')}</p>
        )}
      </div>

      <div className={styles.representation}>
        <span className={styles.label}>Representação</span>
        <span className={styles.representationName}>{organizationName}</span>
      </div>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Venda</h3>
        <div className={styles.grid}>
          {ADHESION_ITEMS.filter((item) => item.section === 'venda').map((item) => (
            <div key={item.key} className={styles.field}>
              {fieldLabel(
                `adhesion-${item.key}`,
                item.label,
                isFilled(form, item.key),
                item.required(form),
              )}
              {renderInput(item)}
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.quotaHeader}>
          <h3 className={styles.sectionTitle}>
            {form.quotas.length > 1
              ? `Cotas desta venda (${form.quotas.length})`
              : 'Dados do plano'}
          </h3>
          {form.quotas.length > 1 && quotaTotalCents > 0 && (
            <span className={styles.quotaTotal}>
              Total:{' '}
              {(quotaTotalCents / 100).toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              })}
            </span>
          )}
        </div>
        <div className={styles.quotaTabs} role="tablist" aria-label="Cotas">
          {form.quotas.map((q, index) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: cotas são posicionais
              key={index}
              type="button"
              role="tab"
              aria-selected={index === activeQuota}
              className={
                index === activeQuota
                  ? `${styles.quotaTab} ${styles.quotaTabActive}`
                  : styles.quotaTab
              }
              onClick={() => setActiveQuota(index)}
            >
              Cota {index + 1}
              {q.groupCode.trim() && (
                <span className={styles.quotaTabSub}>Grupo {q.groupCode.trim()}</span>
              )}
            </button>
          ))}
          {form.quotas.length < MAX_QUOTAS && (
            <button type="button" className={styles.quotaAdd} onClick={addQuota}>
              + Adicionar cota
            </button>
          )}
        </div>
        <div className={styles.grid}>
          {shownQuotaItems(hiddenFields).map((item) => (
            <div
              key={item.key}
              className={
                item.key === 'installments' ? `${styles.field} ${styles.fieldWide}` : styles.field
              }
            >
              {fieldLabel(
                `adhesion-quota-${item.key}`,
                item.label,
                isQuotaFilled(quota, item.key),
                item.required,
              )}
              {renderQuotaInput(item)}
            </div>
          ))}
        </div>
        {form.quotas.length > 1 && (
          <div className={styles.quotaFooter}>
            <span className={styles.documentNote}>
              Ao marcar Ganho, cada cota vira um card no ADM — cada uma com o próprio boleto.
            </span>
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => removeQuota(activeQuota)}
            >
              Remover cota {activeQuota + 1}
            </button>
          </div>
        )}
      </section>

      {SECTIONS.filter((section) =>
        shownAdhesionItems(hiddenFields).some((item) => item.section === section.key),
      ).map((section) => (
        <section key={section.key} className={styles.section}>
          <h3 className={styles.sectionTitle}>{section.title}</h3>
          <div className={styles.grid}>
            {shownAdhesionItems(hiddenFields)
              .filter(
                (item) =>
                  item.section === section.key &&
                  (item.key !== 'spouseName' ||
                    (item.required(form) && !hiddenFields.includes('maritalStatus'))),
              )
              .map((item) => {
                const filled = isFilled(form, item.key)
                const required = item.required(form)
                return (
                  <div
                    key={item.key}
                    className={
                      item.key === 'notes' || item.key === 'address'
                        ? `${styles.field} ${styles.fieldWide}`
                        : styles.field
                    }
                  >
                    {fieldLabel(`adhesion-${item.key}`, item.label, filled, required)}
                    {renderInput(item)}
                  </div>
                )
              })}
          </div>
        </section>
      ))}

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Anexos</h3>
        <AdhesionDocuments organizationId={organizationId} leadId={card.id} />
      </section>

      <datalist id={ADMINISTRATORS_LIST_ID}>
        {administrators.map((item) => (
          <option key={item.id} value={item.name} />
        ))}
      </datalist>

      <div className={styles.actions}>
        <button type="button" className={styles.copyBtn} onClick={handleCopy}>
          <CopyIcon />
          Copiar ficha
        </button>
        <button
          type="button"
          className={styles.copyBtn}
          onClick={handleSendEmail}
          disabled={sendEmail.isPending}
        >
          <MailIcon />
          Enviar pra administradora
        </button>
        <button
          type="button"
          className={styles.saveBtn}
          onClick={handleSave}
          disabled={isSaving || !dirty}
        >
          {isSaving ? 'Salvando…' : dirty ? 'Salvar agora' : 'Salvo automaticamente'}
        </button>
      </div>

      {confirmingSend && (
        <Modal
          open
          onClose={() => setConfirmingSend(null)}
          title="Enviar a ficha pra administradora?"
          size="sm"
          footer={
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.copyBtn}
                onClick={() => setConfirmingSend(null)}
                disabled={sendEmail.isPending}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={styles.saveBtn}
                onClick={() => sendThroughCrm(confirmingSend)}
                disabled={sendEmail.isPending}
              >
                {sendEmail.isPending ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          }
        >
          <p className={styles.confirmText}>
            Vai pelo SyloCRM pra <b>{confirmingSend.name}</b> ({confirmingSend.emails.join(', ')}),
            com a ficha de {card.name} e {documentsQuery.data?.documents.length ?? 0} documento(s)
            anexado(s). Você recebe uma cópia, e a resposta da administradora vai pro seu e-mail.
          </p>
        </Modal>
      )}
    </div>
  )
}
