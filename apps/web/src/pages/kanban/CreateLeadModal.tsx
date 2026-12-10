// CreateLeadModal — formulário mínimo de criação de lead.
// Sem lógica de negócio aqui além de validação de formulário — a criação em
// si (organizationId, permissões) é resolvida pelo backend.

import { Button, Input, Modal, useToast } from '@sylocrm/ui'
import { type FormEvent, useState } from 'react'
import { useCreateLead } from '../../hooks/useLeads'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { useOrganizationSettingsQuery } from '../../hooks/useOrganizationSettings'
import { useTeamMembersQuery } from '../../hooks/useTeam'
import { formatMoneyInput, formatPhoneBR, parseValueToCents } from '../../lib/lead-adapters'
import type { Lead } from '../../lib/leads-api'
import styles from './CreateLeadModal.module.css'

export interface CreateLeadModalProps {
  open: boolean
  organizationId: string
  /** Funil ativo no Kanban — todo lead novo nasce nele, na primeira etapa. */
  funnelId: string
  onClose: () => void
  /** Chamado com o lead recém-criado — o Kanban usa pra abrir o card dele. */
  onCreated?: (lead: Lead) => void
  /** No ADM é "cliente", não "lead". */
  noun?: 'lead' | 'cliente'
}

/** Origem gravada no cliente criado direto no ADM (o campo não aparece lá). */
const CLIENT_SOURCE = 'ADM'

const initialForm = {
  name: '',
  phone: '',
  segment: '',
  value: '',
  quotaCount: '1',
  source: '',
  assignedUserId: '',
  notes: '',
}

export function CreateLeadModal({
  open,
  organizationId,
  funnelId,
  onClose,
  onCreated,
  noun = 'lead',
}: CreateLeadModalProps) {
  const isClient = noun === 'cliente'
  const [form, setForm] = useState(initialForm)
  const [formError, setFormError] = useState<string | null>(null)
  const createLead = useCreateLead(organizationId)
  const { membership } = useActiveOrganization()
  // Sem lead.assign (Vendedor), o lead sempre nasce atribuído a quem cria —
  // o backend força isso independente do que for enviado (ver leads.route.ts),
  // então nem oferecemos a escolha aqui.
  const canAssign = membership?.permissions.includes('lead.assign') ?? false
  const { data: teamData } = useTeamMembersQuery(organizationId)
  const members = teamData?.members ?? []
  const { data: settingsData } = useOrganizationSettingsQuery(organizationId)
  const leadSegments = settingsData?.organization.leadSegments ?? []
  const leadSources = settingsData?.organization.leadSources ?? []
  const { toast } = useToast()

  function updateField<K extends keyof typeof initialForm>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleClose() {
    setForm(initialForm)
    setFormError(null)
    onClose()
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const valueCents = parseValueToCents(form.value)
    const phoneDigits = form.phone.replace(/\D/g, '')
    // Cliente criado direto no ADM não pede origem: entra como "ADM".
    const source = isClient ? CLIENT_SOURCE : form.source.trim()
    if (!form.name.trim() || !form.segment.trim() || !source || valueCents === null) {
      setFormError(
        isClient
          ? 'Preencha nome, telefone, segmento e um valor de cota válido.'
          : 'Preencha nome, telefone, segmento, origem e um valor de cota válido.',
      )
      return
    }
    if (phoneDigits.length < 10) {
      setFormError('Telefone inválido — precisa ter DDD + número (10 ou 11 dígitos).')
      return
    }

    try {
      const lead = await createLead.mutateAsync({
        name: form.name.trim(),
        phone: form.phone.trim(),
        segment: form.segment.trim(),
        valueCents,
        quotaCount: Math.max(1, Number.parseInt(form.quotaCount, 10) || 1),
        source,
        funnelId,
        assignedUserId: form.assignedUserId || null,
        notes: form.notes.trim() || null,
      })
      toast({
        type: 'success',
        title: noun === 'cliente' ? 'Cliente criado com sucesso' : 'Lead criado com sucesso',
      })
      handleClose()
      onCreated?.(lead)
    } catch (error) {
      toast({
        type: 'error',
        title: `Não foi possível criar o ${noun}`,
        description: error instanceof Error ? error.message : undefined,
      })
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={noun === 'cliente' ? 'Novo Cliente' : 'Novo Lead'}
      size="sm"
    >
      <form onSubmit={handleSubmit} className={styles.form} id="create-lead-form">
        <Input
          label="Nome"
          value={form.name}
          onChange={(e) => updateField('name', e.target.value)}
          required
        />
        <Input
          label="Telefone"
          placeholder="(11) 90000-0000"
          value={form.phone}
          onChange={(e) => updateField('phone', formatPhoneBR(e.target.value))}
          required
        />
        <label htmlFor="lead-segment" className={styles.label}>
          Segmento
        </label>
        {leadSegments.length > 0 ? (
          <select
            id="lead-segment"
            className={styles.select}
            value={form.segment}
            onChange={(e) => updateField('segment', e.target.value)}
            required
          >
            <option value="" disabled>
              Selecione…
            </option>
            {leadSegments.map((segment) => (
              <option key={segment} value={segment}>
                {segment}
              </option>
            ))}
          </select>
        ) : (
          <span className={styles.hint}>
            Nenhum tipo de crédito cadastrado. Configure em Configurações → Organização antes de
            criar um lead.
          </span>
        )}
        <Input
          label="Valor do crédito (R$)"
          placeholder="350.000,00"
          inputMode="numeric"
          value={form.value}
          onChange={(e) => updateField('value', formatMoneyInput(e.target.value))}
          required
        />
        <Input
          label="Quantidade de cotas"
          type="number"
          min={1}
          value={form.quotaCount}
          onChange={(e) => updateField('quotaCount', e.target.value.replace(/[^0-9]/g, ''))}
        />
        {!isClient && (
          <label htmlFor="lead-source" className={styles.label}>
            Origem
          </label>
        )}
        {isClient ? null : leadSources.length > 0 ? (
          <select
            id="lead-source"
            className={styles.select}
            value={form.source}
            onChange={(e) => updateField('source', e.target.value)}
            required
          >
            <option value="" disabled>
              Selecione…
            </option>
            {leadSources.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <span className={styles.hint}>
            Nenhuma origem cadastrada. Configure em Configurações → Organização antes de criar um
            lead.
          </span>
        )}
        {canAssign && (
          <>
            <label htmlFor="lead-assignee" className={styles.label}>
              Atribuir a
            </label>
            <select
              id="lead-assignee"
              className={styles.select}
              value={form.assignedUserId}
              onChange={(e) => updateField('assignedUserId', e.target.value)}
            >
              <option value="">Não atribuído</option>
              {members.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.name ?? member.email}
                </option>
              ))}
            </select>
          </>
        )}
        <label htmlFor="lead-notes" className={styles.label}>
          Observações
        </label>
        <textarea
          id="lead-notes"
          className={styles.textarea}
          placeholder="Anote informações relevantes sobre o lead…"
          rows={4}
          value={form.notes}
          onChange={(e) => updateField('notes', e.target.value)}
        />
        {formError && (
          <span role="alert" className={styles.errorText}>
            {formError}
          </span>
        )}
      </form>
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={handleClose}>
          Cancelar
        </Button>
        <Button
          type="submit"
          form="create-lead-form"
          loading={createLead.isPending}
          disabled={leadSegments.length === 0 || leadSources.length === 0}
        >
          Criar lead
        </Button>
      </div>
    </Modal>
  )
}
