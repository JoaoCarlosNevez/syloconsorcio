// Editar % e data prevista de uma comissão (o Dono, o Supervisor na equipe ou
// o Master). Só na do Vendedor o % também muda na ficha de adesão (a API cuida
// disso). Com `percentOnly`, o Supervisor informa só o % da comissão dele —
// data, confirmação e pagamento são com o Dono.

import { Button, Modal } from '@sylocrm/ui'
import { useEffect, useState } from 'react'
import { formatPercentInput, parsePercent, percentToInput } from '../../lib/adhesion-checklist'
import type { CommissionItem, UpdateCommissionPayload } from '../../lib/commissions-api'
import { COMMISSION_KIND_LABELS } from '../../lib/commissions-api'
import { quotaDescription } from '../../lib/commissions-view'
import { formatBRL } from '../../lib/lead-adapters'
import styles from './ComissoesPage.module.css'

interface Props {
  item: CommissionItem | null
  /** Só o % (o Supervisor, na comissão dele, até o Dono confirmar). */
  percentOnly: boolean
  saving: boolean
  onClose: () => void
  onSave: (payload: UpdateCommissionPayload) => void
}

export function CommissionEditModal({ item, percentOnly, saving, onClose, onSave }: Props) {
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
    if (!percentOnly && payDate && payDate !== item.expectedPayDate) {
      payload.expectedPayDate = payDate
    }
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
      title={percentOnly ? 'Informar o seu %' : 'Editar comissão'}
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
            <strong>{item.leadName}</strong> · {quotaDescription(item)} ·{' '}
            {item.kind === 'SELLER'
              ? item.sellerName
              : `${COMMISSION_KIND_LABELS[item.kind]}, venda de ${item.sellerName}`}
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
                  ? `Comissão estimada: R$ ${formatBRL(estimate)} — sujeita à confirmação.`
                  : item.kind === 'SELLER'
                    ? 'Também atualiza o % na ficha de adesão.'
                    : percentOnly
                      ? 'Depois que o Dono confirmar, só ele altera o %.'
                      : 'Não muda a ficha de adesão.'}
              </small>
            )}
          </label>
          {percentOnly ? (
            <p className={styles.editContext}>
              Pagamento previsto: {item.expectedPayDate.split('-').reverse().join('/')}. A data, a
              confirmação e o pagamento ficam com o Dono.
            </p>
          ) : (
            <label className={styles.editField}>
              <span>
                {item.kind === 'REPRESENTATION' ? 'Recebimento previsto' : 'Pagamento previsto'}
              </span>
              <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              <small>Normalmente a sexta-feira seguinte ao Ganho — é uma previsão.</small>
            </label>
          )}
        </div>
      )}
    </Modal>
  )
}
