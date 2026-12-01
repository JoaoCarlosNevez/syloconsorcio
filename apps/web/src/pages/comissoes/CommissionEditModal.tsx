// Editar % e data prevista de uma comissão (Dono ou Supervisor). O % também
// muda na ficha de adesão (a API cuida disso).

import { Button, Modal } from '@sylocrm/ui'
import { useEffect, useState } from 'react'
import { formatPercentInput, parsePercent, percentToInput } from '../../lib/adhesion-checklist'
import type { CommissionItem, UpdateCommissionPayload } from '../../lib/commissions-api'
import { quotaDescription } from '../../lib/commissions-view'
import { formatBRL } from '../../lib/lead-adapters'
import styles from './ComissoesPage.module.css'

interface Props {
  item: CommissionItem | null
  saving: boolean
  onClose: () => void
  onSave: (payload: UpdateCommissionPayload) => void
}

export function CommissionEditModal({ item, saving, onClose, onSave }: Props) {
  const [percent, setPercent] = useState('')
  const [payDate, setPayDate] = useState('')

  useEffect(() => {
    setPercent(percentToInput(item?.percent))
    setPayDate(item?.expectedPayDate ?? '')
  }, [item])

  const parsed = parsePercent(percent)
  const percentInvalid = percent.trim() !== '' && parsed === null
  const estimate = item && parsed !== null ? Math.round((item.creditCents * parsed) / 100) : null

  function handleSave() {
    if (!item) return
    const payload: UpdateCommissionPayload = {}
    if (parsed !== null && parsed !== item.percent) payload.percent = parsed
    if (payDate && payDate !== item.expectedPayDate) payload.expectedPayDate = payDate
    if (Object.keys(payload).length === 0) {
      onClose()
      return
    }
    onSave(payload)
  }

  return (
    <Modal
      open={item !== null}
      onClose={onClose}
      title="Editar comissão"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} loading={saving} disabled={percentInvalid}>
            Salvar
          </Button>
        </>
      }
    >
      {item && (
        <div className={styles.editForm}>
          <p className={styles.editContext}>
            <strong>{item.leadName}</strong> · {quotaDescription(item)} · {item.sellerName}
            <br />
            Crédito da cota: R$ {formatBRL(item.creditCents)}
          </p>
          <label className={styles.editField}>
            <span>Comissão (%)</span>
            <input
              inputMode="decimal"
              placeholder="Ex: 1,5"
              value={percent}
              onChange={(e) => setPercent(formatPercentInput(e.target.value))}
              aria-invalid={percentInvalid}
            />
            {percentInvalid ? (
              <small className={styles.editError}>Informe um % entre 0 e 100.</small>
            ) : (
              <small>
                {estimate !== null
                  ? `Comissão estimada: R$ ${formatBRL(estimate)}`
                  : 'Também atualiza o % na ficha de adesão.'}
              </small>
            )}
          </label>
          <label className={styles.editField}>
            <span>Pagamento previsto</span>
            <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            <small>Normalmente a sexta-feira seguinte ao Ganho — é uma previsão.</small>
          </label>
        </div>
      )}
    </Modal>
  )
}
