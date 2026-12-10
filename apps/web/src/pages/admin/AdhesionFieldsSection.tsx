// Campos da ficha de adesão por funil — no detalhe da organização do Super
// Admin. Marcado = aparece na ficha daquele funil. Desmarcado some da ficha,
// do progresso e do texto pra administradora, e deixa de travar o Ganho.
// Vendedor e Nome ficam sempre (não entram na lista).

import { Button, Skeleton, useToast } from '@sylocrm/ui'
import { useEffect, useMemo, useState } from 'react'
import {
  useOrganizationFunnelsQuery,
  useSetFunnelAdhesionFields,
} from '../../hooks/useOrganizations'
import { ADHESION_FIELD_OPTIONS } from '../../lib/adhesion-checklist'
import { ApiError } from '../../lib/api-client'
import type { AdminFunnel } from '../../lib/organizations-api'
import styles from './AdminPage.module.css'

const GROUPS = [
  { key: 'pessoais', title: 'Dados pessoais' },
  { key: 'cota', title: 'Dados do plano (cada cota)' },
  { key: 'preferencias', title: 'Preferências' },
] as const

const KIND_LABEL: Record<AdminFunnel['kind'], string> = {
  COMMERCIAL: 'Comercial',
  SALES: 'Funil de vendas',
  BACKOFFICE: 'ADM',
  POST_SALE: 'Pós-venda',
}

function funnelLabel(funnel: AdminFunnel): string {
  const kind = KIND_LABEL[funnel.kind]
  const name = funnel.name === kind ? kind : `${funnel.name} (${kind})`
  return funnel.isActive ? name : `${name} — desligado`
}

export function AdhesionFieldsSection({ organizationId }: { organizationId: string }) {
  const { data, isLoading } = useOrganizationFunnelsQuery(organizationId)
  const save = useSetFunnelAdhesionFields(organizationId)
  const { toast } = useToast()
  const funnels = data?.funnels ?? []
  const [funnelId, setFunnelId] = useState('')
  const [hidden, setHidden] = useState<string[]>([])

  const funnel = useMemo(
    () => funnels.find((f) => f.id === funnelId) ?? funnels[0] ?? null,
    [funnels, funnelId],
  )
  const saved = funnel?.adhesionHiddenFields ?? []
  const dirty = hidden.length !== saved.length || hidden.some((key) => !saved.includes(key))

  // Trocou de funil (ou recarregou): volta pro que está salvo nele.
  useEffect(() => {
    setHidden(funnel?.adhesionHiddenFields ?? [])
  }, [funnel])

  if (isLoading) return <Skeleton width="100%" height={160} />
  if (!funnel) return null

  function toggle(key: string, shown: boolean) {
    setHidden((prev) => (shown ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  async function handleSave() {
    if (!funnel) return
    try {
      await save.mutateAsync({ funnelId: funnel.id, hiddenFields: hidden })
      toast({ type: 'success', title: `Ficha do funil ${funnel.name} salva` })
    } catch (error) {
      toast({
        type: 'error',
        title: 'Não deu pra salvar a ficha',
        description: error instanceof ApiError ? error.message : undefined,
      })
    }
  }

  return (
    <div className={styles.adhesionFields}>
      <div className={styles.masterRow} style={{ marginBottom: 0 }}>
        <span className={styles.selectLabel}>Funil</span>
        <select
          className={styles.select}
          value={funnel.id}
          onChange={(e) => setFunnelId(e.target.value)}
          aria-label="Funil da ficha de adesão"
        >
          {funnels.map((f) => (
            <option key={f.id} value={f.id}>
              {funnelLabel(f)}
            </option>
          ))}
        </select>
        <span className={styles.muted}>
          Desmarque o que não deve aparecer na ficha deste funil. Campo desmarcado também deixa de
          travar o Ganho. Vendedor e Nome aparecem sempre.
        </span>
      </div>

      <div className={styles.adhesionGroups}>
        {GROUPS.map((group) => (
          <fieldset key={group.key} className={styles.adhesionGroup}>
            <legend className={styles.selectLabel}>{group.title}</legend>
            {ADHESION_FIELD_OPTIONS.filter((option) => option.group === group.key).map((option) => (
              <label key={option.key} className={styles.adhesionCheck}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(option.key)}
                  onChange={(e) => toggle(option.key, e.target.checked)}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>

      <div className={styles.adhesionActions}>
        <Button type="button" onClick={handleSave} loading={save.isPending} disabled={!dirty}>
          Salvar ficha deste funil
        </Button>
        {dirty && (
          <Button type="button" variant="ghost" onClick={() => setHidden(saved)}>
            Desfazer
          </Button>
        )}
      </div>
    </div>
  )
}
