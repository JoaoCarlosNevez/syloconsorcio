// Checklist de adesão no celular: o vendedor vai preenchendo a ficha item por
// item — cada item é salvo assim que confirma — e anexa os arquivos que a
// administradora pedir, quantos quiser, cada um com um nome (tira a foto ou
// escolhe o arquivo, dá o nome e envia). Mesmo checklist do web (aba Adesão do
// lead), inclusive com várias cotas na mesma venda.

import { Skeleton } from '@sylocrm/ui'
import { type FormEvent, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAdministratorsQuery } from '../../hooks/useAdministrators'
import { useMobileAdhesion } from '../../hooks/useMobileAdhesion'
import { useActiveOrganization } from '../../hooks/useOrganization'
import {
  ADHESION_DOCUMENT_NAME_MAX,
  ADHESION_DOCUMENT_NAME_SUGGESTIONS,
  type AdhesionFieldKey,
  type AdhesionForm,
  type AdhesionSection,
  MAX_INSTALLMENT_TIERS,
  MAX_QUOTAS,
  PAYMENT_METHOD_OPTIONS,
  type QuotaForm,
  adhesionText,
  documentBaseName,
  formatPercentInput,
  formatZipCode,
  installmentTiers,
  installmentsText,
  isCommissionLocked,
  isFilled,
  isQuotaFilled,
  isoToBrDate,
  needsSpouse,
  parsePercent,
  shownAdhesionItems,
  shownQuotaItems,
  withQuotaAdded,
  withQuotaRemoved,
  withTermMonths,
  withTierAdded,
  withTierChanged,
  withTierRemoved,
} from '../../lib/adhesion-checklist'
import { formatMoneyInput, formatPhoneBR } from '../../lib/lead-adapters'
import { formatMoney } from '../../lib/mobile'
import { lookupZipCode } from '../../lib/zip-code'
import styles from './Mobile.module.css'
import { BackBar, Sheet, useToast } from './MobileUi'
import {
  CameraIcon,
  ClipboardIcon,
  FileIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  TickIcon,
} from './icons'

const FILE_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif'
const MAX_BYTES = 10 * 1024 * 1024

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

/** Itens da cota: os obrigatórios primeiro e os opcionais depois de um
 * subtítulo (null) — a lista longa de "Opcional" cansava. Sem os campos
 * escondidos no funil. */
function quotaRows(hidden: readonly string[]) {
  const items = shownQuotaItems(hidden)
  const optional = items.filter((item) => !item.required)
  return [
    ...items.filter((item) => item.required),
    ...(optional.length > 0 ? [null, ...optional] : []),
  ]
}

const MONEY_KEYS: ReadonlySet<string> = new Set([
  'assetValue',
  'downPayment',
  'income',
  'paidAmount',
  'bid',
  'ownResources',
])
const DATE_KEYS: ReadonlySet<string> = new Set(['contractDate', 'paymentDate'])
const PHONE_KEYS: ReadonlySet<string> = new Set(['phone', 'phone2'])
const NUMBER_KEYS: ReadonlySet<string> = new Set([
  'zipCode',
  'prepaidInstallments',
  'installmentDueDay',
  'termMonths',
])

const PLACEHOLDER: Partial<Record<string, string>> = {
  birthplace: 'Cidade/UF',
  address: 'Rua, número, complemento, bairro, cidade/UF',
  zipCode: '00000-000',
  preferredAdministrator: 'Se o cliente preferir alguma',
  contactHours: 'Ex: dias úteis depois das 18h',
  administrator: 'Ex: Porto Seguro, Embracon…',
  assetCode: 'Código na tabela da administradora',
  planTable: 'Ex: Imóvel Plano Leve 200',
  groupCode: 'Ex: 1234',
  quotaNumber: 'Ex: 0123',
  prepaidInstallments: 'Quantidade',
  installmentDueDay: 'Ex: 10 (todo dia 10)',
  termMonths: 'Ex: 200',
  contractNumber: 'Ex: 202602072',
  embeddedPercent: 'Ex: 30 (%)',
  commissionPercent: 'Ex: 1,5',
}

type Target =
  | { kind: 'field'; key: AdhesionFieldKey; label: string }
  | { kind: 'quota'; index: number; key: Exclude<keyof QuotaForm, 'installments'>; label: string }
  | { kind: 'installments'; index: number }
  | { kind: 'newDoc'; file: File }
  | { kind: 'doc'; documentId: string }
  | { kind: 'removeQuota'; index: number }

/** Máscara de cada campo, igual ao web. */
function formatValue(key: string, raw: string): string {
  if (MONEY_KEYS.has(key)) return formatMoneyInput(raw)
  if (PHONE_KEYS.has(key)) return formatPhoneBR(raw)
  if (key === 'zipCode') return formatZipCode(raw)
  if (key === 'commissionPercent' || key === 'embeddedPercent') return formatPercentInput(raw)
  if (key === 'prepaidInstallments' || key === 'termMonths')
    return raw.replace(/\D/g, '').slice(0, 3)
  if (key === 'installmentDueDay') {
    const digits = raw.replace(/\D/g, '').slice(0, 2)
    return digits && Number(digits) > 31 ? '31' : digits
  }
  return raw
}

function inputModeFor(key: string): 'decimal' | 'tel' | 'numeric' | 'email' | 'text' {
  if (MONEY_KEYS.has(key) || key === 'commissionPercent' || key === 'embeddedPercent') {
    return 'decimal'
  }
  if (PHONE_KEYS.has(key)) return 'tel'
  if (NUMBER_KEYS.has(key)) return 'numeric'
  if (key === 'email') return 'email'
  return 'text'
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

/** "07/12" — dia do envio do anexo. */
function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function CheckMark({ done, required }: { done: boolean; required: boolean }) {
  return (
    <span
      className={`${styles.check} ${done ? styles.checkOn : ''} ${!done && !required ? styles.checkOptional : ''}`}
      aria-hidden="true"
    >
      {done ? <TickIcon /> : null}
    </span>
  )
}

/** Campo do nome do anexo com os atalhos (tocar num chip preenche o nome). */
function DocumentNameField({
  draft,
  onChange,
}: {
  draft: string
  onChange: (value: string) => void
}) {
  return (
    <>
      <label className={styles.field}>
        Nome
        <input
          className={styles.input}
          value={draft}
          maxLength={ADHESION_DOCUMENT_NAME_MAX}
          placeholder="Ex: RG do cônjuge"
          enterKeyHint="done"
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <div className={`${styles.chips} ${styles.chipsWrap}`}>
        {ADHESION_DOCUMENT_NAME_SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            className={`${styles.chip} ${draft === suggestion ? styles.chipOn : ''}`}
            onClick={() => onChange(suggestion)}
          >
            {suggestion}
          </button>
        ))}
      </div>
    </>
  )
}

export function MobileAdhesionPage() {
  const { id = '' } = useParams()
  const a = useMobileAdhesion(id)
  const toast = useToast()
  const [target, setTarget] = useState<Target | null>(null)
  const [draft, setDraft] = useState('')
  /** Cota sendo editada na folha das parcelas (faixas), antes de salvar. */
  const [tierDraft, setTierDraft] = useState<QuotaForm | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const cameraInput = useRef<HTMLInputElement | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)
  const { organizationId } = useActiveOrganization()
  const administrators = useAdministratorsQuery(organizationId).data?.items ?? []

  if (a.isLoading) {
    return (
      <main className={styles.content}>
        <BackBar fallback={`/m/leads/${id}`} />
        <Skeleton width="100%" height={96} />
        <Skeleton width="100%" height={200} />
        <Skeleton width="100%" height={260} />
      </main>
    )
  }

  const form = a.form
  const progress = a.progress
  if (!form || !progress || !a.card) {
    return (
      <main className={styles.content}>
        <BackBar fallback={`/m/leads/${id}`} />
        <p className={styles.empty}>Não deu pra abrir a ficha de adesão deste lead.</p>
      </main>
    )
  }

  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const several = form.quotas.length > 1

  async function saveQuotas(next: AdhesionForm, message: string) {
    try {
      await a.save(next)
      setTarget(null)
      toast.show(message)
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra salvar. Tente de novo.')
    }
  }

  function openField(next: Target) {
    setConfirmRemove(false)
    if (next.kind === 'field') setDraft(form?.[next.key] ?? '')
    else if (next.kind === 'quota') setDraft(form?.quotas[next.index]?.[next.key] ?? '')
    setTarget(next)
  }

  /** Aplica o valor no formulário (+ endereço pelo CEP) e salva. */
  async function commit(value: string) {
    if (!form || !target || (target.kind !== 'field' && target.kind !== 'quota')) return
    let next: AdhesionForm
    if (target.kind === 'field') {
      next = { ...form, [target.key]: value }
      if (
        target.key === 'zipCode' &&
        value.replace(/\D/g, '').length === 8 &&
        !form.address.trim()
      ) {
        try {
          const address = await lookupZipCode(value)
          if (address) next = { ...next, address }
        } catch (error) {
          toast.show(error instanceof Error ? `CEP: ${error.message}` : 'Não deu pra buscar o CEP')
        }
      }
    } else {
      const { index, key } = target
      if (key === 'commissionPercent' && value && parsePercent(value) === null) {
        toast.show('Comissão: informe um % maior que 0 e até 100.')
        return
      }
      next = {
        ...form,
        quotas: form.quotas.map((q, i) =>
          i !== index
            ? q
            : key === 'termMonths'
              ? withTermMonths(q, value)
              : { ...q, [key]: value },
        ),
      }
    }
    try {
      await a.save(next)
      setTarget(null)
      toast.show('Salvo')
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra salvar. Tente de novo.')
    }
  }

  function openInstallments(index: number) {
    const quota = form?.quotas[index]
    if (!quota) return
    setConfirmRemove(false)
    setTierDraft({ ...quota, installments: quota.installments.map((tier) => ({ ...tier })) })
    setTarget({ kind: 'installments', index })
  }

  async function saveInstallments(event: FormEvent) {
    event.preventDefault()
    if (!form || !tierDraft || target?.kind !== 'installments') return
    if (installmentTiers(tierDraft.installments) === null) {
      toast.show('Confira as faixas: em ordem, sem pular nem repetir parcela, com valor.')
      return
    }
    const { index } = target
    await saveQuotas(
      { ...form, quotas: form.quotas.map((q, i) => (i === index ? tierDraft : q)) },
      'Parcelas salvas',
    )
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void commit(draft.trim())
  }

  /** Escolhido o arquivo, abre a folha pra dar o nome (já com o do arquivo). */
  function onPickFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_BYTES) {
      toast.show('Arquivo grande demais — envie até 10 MB.')
      return
    }
    setConfirmRemove(false)
    setDraft(documentBaseName(file.name))
    setTarget({ kind: 'newDoc', file })
  }

  async function onUpload(event: FormEvent) {
    event.preventDefault()
    if (target?.kind !== 'newDoc') return
    try {
      await a.uploadDocument(draft.trim(), target.file)
      setTarget(null)
      toast.show('Anexo enviado')
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra anexar. Tente de novo.')
    }
  }

  function openDocument(documentId: string, name: string) {
    setConfirmRemove(false)
    setDraft(name)
    setTarget({ kind: 'doc', documentId })
  }

  async function onRename(event: FormEvent, documentId: string, currentName: string) {
    event.preventDefault()
    const name = draft.trim()
    if (!name) {
      toast.show('Dê um nome ao anexo.')
      return
    }
    if (name === currentName) {
      setTarget(null)
      return
    }
    try {
      await a.renameDocument(documentId, name)
      setTarget(null)
      toast.show('Nome do anexo salvo')
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra renomear. Tente de novo.')
    }
  }

  async function onRemove(documentId: string) {
    try {
      await a.removeDocument(documentId)
      setTarget(null)
      toast.show('Anexo apagado')
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra apagar.')
    }
  }

  async function onCopy() {
    if (!form) return
    const sellerName = form.sellerUserId ? a.memberName(form.sellerUserId) : null
    try {
      await navigator.clipboard.writeText(
        adhesionText(form, { organizationName: a.organizationName, sellerName }, a.hiddenFields),
      )
      toast.show('Ficha copiada — cole no portal da administradora')
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra copiar')
    }
  }

  /** "1,5% · ≈ R$ 3.000 (previsão)" — a comissão é estimada até o Dono ou o Supervisor
   * confirmar. */
  function commissionSummary(percentText: string, index: number, locked: boolean): string {
    // Obrigatória: sem o % o Ganho não sai (regra da ficha completa).
    if (!percentText) return 'Falta preencher — o % que você recebe por esta cota'
    const cents = a.commissionEstimate(index, percentText)
    const value = cents === null ? '' : ` · ≈ ${formatMoney(cents)} (previsão)`
    return `${percentText}%${value}${locked ? ' · confirmada' : ''}`
  }

  function fieldRow(key: AdhesionFieldKey, label: string, required: boolean) {
    if (!form) return null
    const done = isFilled(form, key)
    const shown = key === 'sellerUserId' ? (a.memberName(form[key]) ?? '') : form[key]
    return (
      <button
        key={key}
        type="button"
        className={styles.row}
        onClick={() => openField({ kind: 'field', key, label })}
      >
        <CheckMark done={done} required={required} />
        <span className={styles.grow}>
          <span className={styles.rowTitle}>{label}</span>
          <span className={`${styles.rowSub} ${!done && required ? styles.rowMissing : ''}`}>
            {done ? shown : required ? 'Falta preencher' : 'Opcional'}
          </span>
        </span>
      </button>
    )
  }

  // ── Folha de edição ──
  const editingKey =
    target && (target.kind === 'field' || target.kind === 'quota') ? target.key : null
  const options: readonly string[] | null =
    editingKey === 'maritalStatus'
      ? MARITAL_STATUS_OPTIONS
      : editingKey === 'paymentMethod'
        ? PAYMENT_METHOD_OPTIONS
        : null

  const draftCommissionCents =
    target?.kind === 'quota' && target.key === 'commissionPercent'
      ? a.commissionEstimate(target.index, draft)
      : null

  const newDoc = target?.kind === 'newDoc' ? target : null
  const currentDoc =
    target?.kind === 'doc' ? a.documents.find((d) => d.id === target.documentId) : undefined

  return (
    <main className={styles.content}>
      <BackBar fallback={`/m/leads/${id}`} />

      <section className={`${styles.card} ${styles.goalCard}`}>
        <p className={styles.eyebrow}>Checklist de adesão</p>
        <div className={styles.goalHead}>
          <span className={styles.rowTitle}>{a.card.name}</span>
          <strong>{percent}%</strong>
        </div>
        <div className={styles.goalTrack}>
          <div className={styles.goalFill} style={{ width: `${percent}%` }} />
        </div>
        <p className={styles.note}>
          {progress.missing.length === 0
            ? 'Tudo pronto pra fazer a adesão.'
            : `${progress.done} de ${progress.total} itens. Faltam: ${progress.missing.slice(0, 3).join(', ')}${progress.missing.length > 3 ? ` e mais ${progress.missing.length - 3}` : ''}.`}
        </p>
      </section>

      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Anexos</h2>
          {a.documents.length > 0 && <span className={styles.count}>{a.documents.length}</span>}
        </div>
        <div className={`${styles.card} ${styles.list}`}>
          {a.documentsLoading ? (
            <div className={styles.row}>
              <Skeleton width="100%" height={36} />
            </div>
          ) : a.documents.length === 0 ? (
            <p className={`${styles.note} ${styles.attachEmpty}`}>
              Nenhum anexo ainda. Anexe os documentos que a administradora pedir.
            </p>
          ) : (
            a.documents.map((doc) => (
              <button
                key={doc.id}
                type="button"
                className={styles.row}
                onClick={() => openDocument(doc.id, doc.name)}
              >
                <span className={styles.attachIcon} aria-hidden="true">
                  <FileIcon />
                </span>
                <span className={styles.grow}>
                  <span className={`${styles.rowTitle} ${styles.rowTitleWrap}`}>{doc.name}</span>
                  <span className={`${styles.rowSub} ${styles.attachMeta}`}>
                    {doc.fileName} · {formatSize(doc.sizeBytes)} · {formatDay(doc.createdAt)}
                  </span>
                </span>
                <PencilIcon />
              </button>
            ))
          )}
        </div>
        <div className={styles.attachActions}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={a.isUploading}
            onClick={() => fileInput.current?.click()}
          >
            <FileIcon />
            {a.isUploading ? 'Enviando…' : 'Anexar arquivo'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnLine}`}
            disabled={a.isUploading}
            onClick={() => cameraInput.current?.click()}
          >
            <CameraIcon />
            Tirar foto
          </button>
        </div>
        <p className={styles.note}>PDF ou foto (JPG, PNG, WEBP, HEIC) até 10 MB.</p>
        <input
          ref={fileInput}
          type="file"
          accept={FILE_ACCEPT}
          hidden
          onChange={(event) => {
            onPickFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(event) => {
            onPickFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </section>

      <section>
        <h2 className={styles.sectionTitle}>Venda</h2>
        <div className={`${styles.card} ${styles.list}`}>
          {fieldRow('sellerUserId', 'Vendedor', true)}
        </div>
      </section>

      {form.quotas.map((quota, index) => (
        <section key={`quota-${index + 1}`}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>
              {several ? `Cota ${index + 1} de ${form.quotas.length}` : 'Dados do plano'}
            </h2>
            {several && (
              <button
                type="button"
                className={`${styles.link} ${styles.linkDanger}`}
                onClick={() => setTarget({ kind: 'removeQuota', index })}
              >
                Remover cota
              </button>
            )}
          </div>
          <div className={`${styles.card} ${styles.list}`}>
            {quotaRows(a.hiddenFields).map((item) => {
              if (item === null) {
                return (
                  <p key="opcionais" className={styles.listLabel}>
                    Opcionais
                  </p>
                )
              }
              const done = isQuotaFilled(quota, item.key)
              if (item.key === 'installments') {
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={styles.row}
                    onClick={() => openInstallments(index)}
                  >
                    <CheckMark done={done} required={item.required} />
                    <span className={styles.grow}>
                      <span className={styles.rowTitle}>{item.label}</span>
                      <span
                        className={`${styles.rowSub} ${!done && item.required ? styles.rowMissing : ''}`}
                      >
                        {done
                          ? installmentsText(installmentTiers(quota.installments) ?? [])
                          : item.required
                            ? 'Falta preencher'
                            : 'Opcional'}
                      </span>
                    </span>
                  </button>
                )
              }
              const key = item.key
              const isCommission = key === 'commissionPercent'
              const locked = isCommission && isCommissionLocked(quota, a.canManageCommissions)
              return (
                <button
                  key={item.key}
                  type="button"
                  className={styles.row}
                  onClick={() =>
                    locked
                      ? toast.show('Comissão confirmada — só o Dono ou o Supervisor altera o %.')
                      : openField({ kind: 'quota', index, key, label: item.label })
                  }
                >
                  <CheckMark done={done} required={item.required} />
                  <span className={styles.grow}>
                    <span className={styles.rowTitle}>{item.label}</span>
                    <span
                      className={`${styles.rowSub} ${!done && item.required ? styles.rowMissing : ''}`}
                    >
                      {isCommission
                        ? commissionSummary(quota.commissionPercent, index, locked)
                        : done
                          ? DATE_KEYS.has(key)
                            ? isoToBrDate(quota[key])
                            : quota[key]
                          : item.required
                            ? 'Falta preencher'
                            : 'Opcional'}
                    </span>
                  </span>
                  {locked && <LockIcon />}
                </button>
              )
            })}
          </div>
        </section>
      ))}

      {form.quotas.length < MAX_QUOTAS && (
        <button
          type="button"
          className={`${styles.btn} ${styles.btnLine}`}
          disabled={a.isSaving}
          onClick={() =>
            saveQuotas(withQuotaAdded(form), `Cota ${form.quotas.length + 1} adicionada`)
          }
        >
          <PlusIcon />
          Adicionar outra cota
        </button>
      )}
      {!several && (
        <p className={styles.note}>
          Venda com mais de um grupo pra fechar o valor? Adicione uma cota pra cada. Ao marcar
          Ganho, cada cota vira um card no ADM.
        </p>
      )}

      {SECTIONS.filter((section) =>
        shownAdhesionItems(a.hiddenFields).some((item) => item.section === section.key),
      ).map((section) => (
        <section key={section.key}>
          <h2 className={styles.sectionTitle}>{section.title}</h2>
          <div className={`${styles.card} ${styles.list}`}>
            {shownAdhesionItems(a.hiddenFields)
              .filter(
                (item) =>
                  item.section === section.key &&
                  (item.key !== 'spouseName' ||
                    (needsSpouse(form.maritalStatus) && !a.hiddenFields.includes('maritalStatus'))),
              )
              .map((item) => fieldRow(item.key, item.label, item.required(form)))}
          </div>
        </section>
      ))}

      <button type="button" className={`${styles.btn} ${styles.btnLine}`} onClick={onCopy}>
        <ClipboardIcon />
        Copiar ficha pra administradora
      </button>

      {target?.kind === 'installments' && tierDraft && (
        <Sheet onClose={() => setTarget(null)}>
          <h3>Parcelas</h3>
          <p className={styles.note}>
            Parcela fixa = uma faixa só. Valor diferente em algumas parcelas? Adicione outra faixa
            (ex: da 1ª à 12ª R$ 800,00 e da 13ª à 200ª R$ 534,92).
          </p>
          <form className={styles.form} onSubmit={saveInstallments}>
            {tierDraft.installments.map((tier, tierIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: faixas não têm id; a ordem é a identidade
              <div key={tierIndex} className={styles.tierRow}>
                <input
                  className={`${styles.input} ${styles.tierNumber}`}
                  inputMode="numeric"
                  placeholder="De"
                  aria-label={`Faixa ${tierIndex + 1}: da parcela`}
                  value={tier.from}
                  onChange={(event) =>
                    setTierDraft(
                      withTierChanged(
                        tierDraft,
                        tierIndex,
                        'from',
                        event.target.value,
                        formatMoneyInput,
                      ),
                    )
                  }
                />
                <span className={styles.tierLabel}>até</span>
                <input
                  className={`${styles.input} ${styles.tierNumber}`}
                  inputMode="numeric"
                  placeholder={tierDraft.termMonths || 'Até'}
                  aria-label={`Faixa ${tierIndex + 1}: até a parcela`}
                  value={tier.to}
                  onChange={(event) =>
                    setTierDraft(
                      withTierChanged(
                        tierDraft,
                        tierIndex,
                        'to',
                        event.target.value,
                        formatMoneyInput,
                      ),
                    )
                  }
                />
                <input
                  className={styles.input}
                  inputMode="decimal"
                  placeholder="R$ 0,00"
                  aria-label={`Faixa ${tierIndex + 1}: valor da parcela`}
                  value={tier.value}
                  onChange={(event) =>
                    setTierDraft(
                      withTierChanged(
                        tierDraft,
                        tierIndex,
                        'value',
                        event.target.value,
                        formatMoneyInput,
                      ),
                    )
                  }
                />
                {tierDraft.installments.length > 1 && (
                  <button
                    type="button"
                    className={styles.tierRemove}
                    aria-label={`Remover faixa ${tierIndex + 1}`}
                    onClick={() => setTierDraft(withTierRemoved(tierDraft, tierIndex))}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {tierDraft.installments.length < MAX_INSTALLMENT_TIERS && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnLine}`}
                onClick={() => setTierDraft(withTierAdded(tierDraft))}
              >
                <PlusIcon />
                Parcela com outro valor
              </button>
            )}
            <button
              type="submit"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={a.isSaving}
            >
              {a.isSaving ? 'Salvando…' : 'Salvar'}
            </button>
          </form>
        </Sheet>
      )}

      {target?.kind === 'removeQuota' && (
        <Sheet onClose={() => setTarget(null)}>
          <h3>Remover a cota {target.index + 1}?</h3>
          <p className={styles.note}>Os dados do plano desta cota são apagados da ficha.</p>
          <div className={styles.two}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnLine}`}
              onClick={() => setTarget(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnDanger}`}
              disabled={a.isSaving}
              onClick={() => saveQuotas(withQuotaRemoved(form, target.index), 'Cota removida')}
            >
              {a.isSaving ? 'Removendo…' : 'Remover'}
            </button>
          </div>
        </Sheet>
      )}

      {target && (target.kind === 'field' || target.kind === 'quota') && (
        <Sheet onClose={() => setTarget(null)}>
          <h3>{target.label}</h3>
          {target.kind === 'field' && target.key === 'sellerUserId' ? (
            <div className={styles.options}>
              {a.members.map((member) => (
                <button
                  key={member.userId}
                  type="button"
                  className={`${styles.option} ${member.userId === form.sellerUserId ? styles.optionOn : ''}`}
                  disabled={a.isSaving}
                  onClick={() => commit(member.userId)}
                >
                  {member.name ?? member.email}
                </button>
              ))}
            </div>
          ) : options ? (
            <div className={styles.options}>
              {options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`${styles.option} ${option === draft ? styles.optionOn : ''}`}
                  disabled={a.isSaving}
                  onClick={() => commit(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          ) : (
            <form className={styles.form} onSubmit={onSubmit}>
              {target.key === 'notes' ? (
                <textarea
                  className={`${styles.input} ${styles.textarea}`}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  aria-label={target.label}
                />
              ) : (
                <input
                  className={styles.input}
                  type={DATE_KEYS.has(target.key) ? 'date' : 'text'}
                  value={draft}
                  inputMode={inputModeFor(target.key)}
                  placeholder={PLACEHOLDER[target.key]}
                  list={target.key === 'administrator' ? 'mobile-administrators' : undefined}
                  onChange={(event) => setDraft(formatValue(target.key, event.target.value))}
                  aria-label={target.label}
                  // biome-ignore lint/a11y/noAutofocus: a folha abre pra digitar esse campo
                  autoFocus
                />
              )}
              {target.key === 'administrator' && (
                // Sugestões: Configurações → Administradoras.
                <datalist id="mobile-administrators">
                  {administrators.map((item) => (
                    <option key={item.id} value={item.name} />
                  ))}
                </datalist>
              )}
              {target.kind === 'quota' && target.key === 'commissionPercent' && (
                <p className={styles.note}>
                  {draftCommissionCents === null
                    ? 'Sobre o crédito desta cota.'
                    : `Comissão estimada: ${formatMoney(draftCommissionCents)}.`}{' '}
                  É uma previsão: o Dono ou o Supervisor confirma, e o pagamento costuma sair na
                  sexta seguinte ao Ganho.
                </p>
              )}
              {target.kind === 'field' && target.key === 'zipCode' && !form.address.trim() && (
                <p className={styles.note}>O endereço é preenchido pelo CEP.</p>
              )}
              <button
                type="submit"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={a.isSaving}
              >
                {a.isSaving ? 'Salvando…' : 'Salvar'}
              </button>
            </form>
          )}
        </Sheet>
      )}

      {newDoc && (
        <Sheet onClose={() => setTarget(null)}>
          <h3>Nome do anexo</h3>
          <p className={styles.note}>
            {newDoc.file.name} · {formatSize(newDoc.file.size)}
          </p>
          <form className={styles.form} onSubmit={onUpload}>
            <DocumentNameField draft={draft} onChange={setDraft} />
            <button
              type="submit"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={a.isUploading}
            >
              {a.isUploading ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
        </Sheet>
      )}

      {currentDoc && (
        <Sheet onClose={() => setTarget(null)}>
          <h3>{currentDoc.name}</h3>
          <p className={styles.note}>
            {currentDoc.fileName} · {formatSize(currentDoc.sizeBytes)} · enviado em{' '}
            {formatDay(currentDoc.createdAt)}
          </p>
          {confirmRemove ? (
            <>
              <p className={styles.note}>Apagar este anexo? Não dá pra desfazer.</p>
              <div className={styles.two}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnLine}`}
                  onClick={() => setConfirmRemove(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnDanger}`}
                  disabled={a.isRemoving}
                  onClick={() => onRemove(currentDoc.id)}
                >
                  {a.isRemoving ? 'Apagando…' : 'Apagar'}
                </button>
              </div>
            </>
          ) : (
            <>
              <form
                className={styles.form}
                onSubmit={(event) => void onRename(event, currentDoc.id, currentDoc.name)}
              >
                <DocumentNameField draft={draft} onChange={setDraft} />
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={a.isRenaming}
                >
                  {a.isRenaming ? 'Salvando…' : 'Salvar nome'}
                </button>
              </form>
              <div className={styles.two}>
                {currentDoc.url ? (
                  <a
                    href={currentDoc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.btn} ${styles.btnGhost}`}
                  >
                    Abrir
                  </a>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnDangerLine}`}
                  onClick={() => setConfirmRemove(true)}
                >
                  Apagar
                </button>
              </div>
            </>
          )}
        </Sheet>
      )}

      {toast.node}
    </main>
  )
}
