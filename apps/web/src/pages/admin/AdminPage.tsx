// AdminPage — painel do Super Admin: Representações (tenants) e Usuários (cross-org).
//
// Restrita a usuários com isPlatformAdmin=true (ver useCurrentUser). Não é
// um Role de Membership — é uma capacidade de nível plataforma.

import { Badge, Button, DataTable, OrganizationAvatar, Skeleton, Tabs } from '@sylocrm/ui'
import type { ColumnDef } from '@sylocrm/ui'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppLayout } from '../../components/layout/AppLayout'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useOrganizationsQuery, usePlatformMembersQuery } from '../../hooks/useOrganizations'
import { type AdminUserRow, buildAdminUserRows } from '../../lib/admin-users'
import type { Organization, PlatformMember } from '../../lib/organizations-api'
import styles from './AdminPage.module.css'
import { CreatePlatformUserModal } from './CreatePlatformUserModal'
import { CreateRepresentationModal } from './CreateRepresentationModal'
import { DeletePlatformUserModal } from './DeletePlatformUserModal'

const TYPE_LABEL: Record<Organization['type'], string> = {
  INCORPORADORA: 'Diretoria',
  MASTER: 'Master',
  REPRESENTACAO: 'Representação',
}

const ROLE_LABEL: Record<PlatformMember['role'], string> = {
  ADMIN: 'Dono',
  MANAGER: 'Supervisor',
  BACKOFFICE: 'Administrativo',
  SELLER: 'Vendedor',
}

const STATUS_LABEL: Record<PlatformMember['status'], string> = {
  ACTIVE: 'Ativo',
  INVITED: 'Convidado',
  SUSPENDED: 'Desativado',
}

function RepresentacoesTab() {
  const { data, isLoading } = useOrganizationsQuery()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const navigate = useNavigate()
  const organizations = data?.organizations ?? []
  // Arquivadas no fim da lista.
  const rows = [...organizations].sort(
    (a, b) => Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt)),
  )

  const columns: ColumnDef<Organization>[] = [
    {
      key: 'icon',
      header: '',
      width: '56px',
      render: (row) => (
        <OrganizationAvatar
          id={row.id}
          name={row.name}
          iconUrl={row.isWhiteLabel ? row.branding?.iconUrl : null}
          size={32}
          className={styles.orgIcon}
        />
      ),
    },
    {
      key: 'name',
      header: 'Nome',
      render: (row) =>
        row.archivedAt ? (
          <span className={styles.archivedName}>
            {row.name} <Badge variant="slate">Arquivada</Badge>
          </span>
        ) : (
          row.name
        ),
    },
    { key: 'type', header: 'Tipo', render: (row) => TYPE_LABEL[row.type] },
    {
      key: 'master',
      header: 'Master',
      render: (row) => {
        const count = organizations.filter((o) => o.parentOrganizationId === row.id).length
        if (row.type === 'INCORPORADORA') {
          return `${count} ${count === 1 ? 'Master' : 'Masters'}`
        }
        if (row.type === 'MASTER') {
          const diretoria = organizations.find((o) => o.id === row.parentOrganizationId)
          const reps = `${count} ${count === 1 ? 'representação' : 'representações'}`
          return diretoria ? `${reps} · ${diretoria.name}` : reps
        }
        const master = organizations.find((o) => o.id === row.parentOrganizationId)
        return master ? master.name : <span className={styles.muted}>Independente</span>
      },
    },
  ]

  return (
    <div className={styles.tabContent}>
      <div className={styles.tabHeader}>
        <p className={styles.subtitle}>
          Representações, Masters e Diretorias cadastrados na plataforma.
        </p>
        <Button type="button" onClick={() => setIsCreateOpen(true)}>
          Nova organização
        </Button>
      </div>

      <div className={styles.tableWrapper}>
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(row) => row.id}
          isLoading={isLoading}
          emptyTitle="Nenhuma representação ainda"
          emptyDescription="Crie a primeira representação para começar."
          onRowClick={(row) => navigate(`/app/admin/${row.id}`)}
        />
      </div>

      <CreateRepresentationModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
    </div>
  )
}

function UsuariosTab() {
  const { data, isLoading } = usePlatformMembersQuery()
  const { data: currentUser } = useCurrentUser()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PlatformMember | null>(null)
  const rows = buildAdminUserRows(data?.members ?? [], data?.platformAdmins ?? [])

  const columns: ColumnDef<AdminUserRow>[] = [
    {
      key: 'name',
      header: 'Nome',
      render: (row) => (
        <span className={styles.userName}>
          {row.name ?? '—'}
          {row.isPlatformAdmin && <Badge variant="purple">Super Admin</Badge>}
        </span>
      ),
    },
    { key: 'email', header: 'E-mail', render: (row) => row.email },
    {
      key: 'role',
      header: 'Papel',
      render: (row) =>
        row.member ? <Badge variant="slate">{ROLE_LABEL[row.member.role]}</Badge> : '—',
    },
    {
      key: 'organizationName',
      header: 'Representação',
      render: (row) =>
        row.member?.organizationName ?? <span className={styles.muted}>Sem organização</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) =>
        row.member ? (
          <Badge variant={row.member.status === 'ACTIVE' ? 'green' : 'red'}>
            {STATUS_LABEL[row.member.status]}
          </Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: '',
      // Não apaga a si mesmo nem outro Super Admin pela tabela.
      render: (row) =>
        row.userId === currentUser?.id || row.isPlatformAdmin || !row.member ? null : (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => setDeleteTarget(row.member)}
          >
            Apagar
          </Button>
        ),
    },
  ]

  return (
    <div className={styles.tabContent}>
      <div className={styles.tabHeader}>
        <p className={styles.subtitle}>
          Todos os usuários cadastrados na plataforma — Super Admins primeiro.
        </p>
        <Button type="button" onClick={() => setIsCreateOpen(true)}>
          Novo Usuário
        </Button>
      </div>

      <div className={styles.tableWrapper}>
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(row) => row.key}
          isLoading={isLoading}
          emptyTitle="Nenhum usuário ainda"
          emptyDescription="Crie o primeiro usuário para uma representação."
        />
      </div>

      <CreatePlatformUserModal open={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
      <DeletePlatformUserModal member={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  )
}

export function AdminPage() {
  const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser()
  const [activeTab, setActiveTab] = useState<'representacoes' | 'usuarios'>('representacoes')

  if (isLoadingUser) {
    return (
      <AppLayout>
        <div className={styles.page}>
          <Skeleton variant="text" width="240px" height="28px" />
          <Skeleton variant="rect" width="100%" height="280px" style={{ borderRadius: 16 }} />
        </div>
      </AppLayout>
    )
  }

  if (!currentUser?.isPlatformAdmin) {
    return (
      <AppLayout>
        <div className={styles.denied}>Esta área é restrita ao Super Admin da plataforma.</div>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className={styles.page} style={{ maxWidth: 'none' }}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Administração</h1>
          </div>
        </header>

        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key as 'representacoes' | 'usuarios')}
          items={[
            { key: 'representacoes', label: 'Representações', content: <RepresentacoesTab /> },
            { key: 'usuarios', label: 'Usuários', content: <UsuariosTab /> },
          ]}
        />
      </div>
    </AppLayout>
  )
}
