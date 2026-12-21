// MaskedCpf — o CPF do cliente aparece mascarado (***.456.789-**) e só abre
// inteiro quando a pessoa toca em "mostrar" (LGPD: não deixar o número
// exposto na tela à toa). Some de novo ao trocar de lead.

import { useState } from 'react'
import { maskCPF } from '../../lib/lead-adapters'
import styles from './MaskedCpf.module.css'

export function MaskedCpf({ cpf }: { cpf: string | null | undefined }) {
  const [revealed, setRevealed] = useState(false)
  if (!cpf) return <>—</>
  return (
    <span className={styles.wrap}>
      <span className={styles.value}>{revealed ? cpf : maskCPF(cpf)}</span>
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setRevealed((value) => !value)}
        aria-label={revealed ? 'Esconder CPF' : 'Mostrar CPF'}
      >
        {revealed ? 'esconder' : 'mostrar'}
      </button>
    </span>
  )
}
