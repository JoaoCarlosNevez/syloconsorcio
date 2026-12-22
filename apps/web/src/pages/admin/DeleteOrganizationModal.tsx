// DeleteOrganizationModal — Super Admin apaga uma organização (instância)
// inteira, de qualquer tipo. Irreversível: pede o nome digitado pra confirmar.
// O que sai: ver DeleteOrganizationUseCase.

import { Button, Modal, useToast } from '@sylocrm/ui'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDeleteOrganization } from '../../hooks/useOrganizations'
import type { Organization } from '../../lib/organizations-api'
import styles from './AdminPage.module.css'

const LINKED_NOTE: Record<Organization['type'], string> = {
  INCORPORADORA: 'Os Masters ligados continuam existindo, só sem a Diretoria.',
  MASTER: 'As Representações ligadas continuam existindo, só sem o Master.',
  REPRESENTACAO: '',
}

export function DeleteOrganizationModal({
  organization,
  open,
  onClose,
}: {
  organization: Organization
  open: boolean
  onClose: () => void
}) {
  const deleteOrganization = useDeleteOrganization()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [typed, setTyped] = useState('')
  const matches = typed.trim() === organization.name.trim()

  function close() {
    setTyped('')
    onClose()
  }

  async function handleConfirm() {
    if (!matches) return
    try {
      const result = await deleteOrganization.mutateAsync(organization.id)
      toast({
        type: 'success',
        title: `${organization.name} foi apagada`,
        description:
          result.deletedUserCount > 0
            ? `${result.deletedUserCount} login(s) sem outra empresa também foram apagados.`
            : undefined,
      })
      navigate('/app/admin', { replace: true })
    } catch (error) {
      toast({
        type: 'error',
        title: 'Não foi possível apagar a organização',
        description: error instanceof Error ? error.message : undefined,
      })
    }
  }

  return (
    <Modal open={open} onClose={close} title={`Apagar ${organization.name}?`} size="sm">
      <p>
        Apaga de vez a organização e tudo dela: leads, fichas, documentos, propostas, comissões,
        tarefas, chat e histórico. Quem só estava nela perde o login.{' '}
        {LINKED_NOTE[organization.type]} <strong>Não dá pra desfazer.</strong>
      </p>
      <label className={styles.confirmLabel}>
        Digite <strong>{organization.name}</strong> para confirmar
        <input
          className={styles.confirmInput}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          aria-label="Nome da organização"
        />
      </label>
      <div className={styles.modalActions}>
        <Button type="button" variant="secondary" onClick={close}>
          Cancelar
        </Button>
        <Button
          type="button"
          variant="danger"
          disabled={!matches}
          loading={deleteOrganization.isPending}
          onClick={handleConfirm}
        >
          Apagar de vez
        </Button>
      </div>
    </Modal>
  )
}
