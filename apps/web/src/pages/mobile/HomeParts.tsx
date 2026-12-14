// Peças do início do celular, usadas por todos os perfis: o cabeçalho com
// saudação e foto, os leads da fila esperando aceite, as tarefas do dia e os
// cartões de número.

import { Skeleton } from '@sylocrm/ui'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { type CardComparison, DeltaIndicator } from '../../components/dashboard/DeltaIndicator'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useMyLeadOffersQuery } from '../../hooks/useLeadQueue'
import { useNotificationsQuery } from '../../hooks/useNotifications'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { formatCountdown } from '../../lib/lead-queue-api'
import { formatMoney, groupTasks } from '../../lib/mobile'
import type { Task } from '../../lib/tasks-api'
import styles from './Mobile.module.css'
import { TaskRow } from './TaskRow'
import { BellIcon, BoltIcon } from './icons'

function greeting(date: Date): string {
  const hour = date.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

/** Sino dos Avisos (a lista do sininho), com a contagem de não lidos. */
export function BellLink() {
  const { organizationId } = useActiveOrganization()
  const unread = useNotificationsQuery(organizationId).data?.unreadCount ?? 0
  const label = unread > 0 ? `Avisos, ${unread} não lido${unread === 1 ? '' : 's'}` : 'Avisos'
  return (
    <Link to="/m/avisos" className={styles.bell} aria-label={label}>
      <BellIcon />
      {unread > 0 && (
        <span className={styles.bellCount} aria-hidden="true">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}

/** Saudação, sino dos Avisos e foto; `subtitle` troca a data (ex: nome da
 * organização). */
export function HomeHeader({ now, subtitle }: { now: number; subtitle?: string }) {
  const today = new Date(now)
  const { membership } = useActiveOrganization()
  const { data: user } = useCurrentUser()
  const firstName = user?.name?.trim().split(/\s+/)[0] ?? ''
  return (
    <div className={styles.top}>
      <div>
        <p className={styles.eyebrow}>
          {subtitle ??
            today.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <h1 className={styles.title}>
          {greeting(today)}
          {firstName ? `, ${firstName}` : ''}
        </h1>
      </div>
      <div className={styles.headerActions}>
        <BellLink />
        <Link
          to="/m/perfil"
          className={styles.avatar}
          aria-label={`Perfil${membership ? ` · ${membership.organizationName}` : ''}`}
        >
          <span className={styles.avatarInner}>
            {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user?.name ?? '?')}
          </span>
        </Link>
      </div>
    </div>
  )
}

/** Leads da fila esperando o aceite do usuário, com a contagem regressiva. */
export function OfferCards({ now }: { now: number }) {
  const { organizationId } = useActiveOrganization()
  const offers = useMyLeadOffersQuery(organizationId)
  const open = (offers.data?.offers ?? []).filter(
    (offer) => new Date(offer.expiresAt).getTime() > now,
  )
  return (
    <>
      {open.map((offer) => (
        <Link key={offer.id} to={`/m/oferta/${offer.id}`} className={styles.offerCard}>
          <span className={`${styles.iconBox} ${styles.iconOffer}`}>
            <BoltIcon />
          </span>
          <div className={styles.grow}>
            <b>Lead da fila esperando você</b>
            <p className={styles.note}>
              {offer.lead.name} · {offer.lead.segment} · {formatMoney(offer.lead.valueCents)}
            </p>
          </div>
          <span className={styles.offerTime}>{formatCountdown(offer.expiresAt, now)}</span>
        </Link>
      ))}
    </>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className={styles.statGrid}>{children}</div>
}

export function Stat({
  label,
  value,
  caption,
  tone = 'default',
  to,
  comparison,
}: {
  label: string
  value: string
  caption?: string
  tone?: 'default' | 'danger' | 'ok'
  to?: string
  /** Variação contra o período anterior (números do período). */
  comparison?: CardComparison
}) {
  const className = `${styles.card} ${styles.stat} ${tone === 'danger' ? styles.statDanger : ''} ${tone === 'ok' ? styles.statOk : ''}`
  const body = (
    <>
      <span className={styles.statLabel}>{label}</span>
      <strong className={styles.statValue}>{value}</strong>
      {caption && <span className={styles.statCaption}>{caption}</span>}
      {comparison && <DeltaIndicator comparison={comparison} />}
    </>
  )
  return to ? (
    <Link to={to} className={`${className} ${styles.rowLink}`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}

/** Barra de progresso da meta (0–100+). */
export function GoalBar({ percent }: { percent: number | null }) {
  const width = Math.min(100, Math.max(0, percent ?? 0))
  return (
    <div className={styles.goalTrack}>
      <div className={styles.goalFill} style={{ width: `${width}%` }} />
    </div>
  )
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** Tarefas do dia no início: as atrasadas numa seção própria (só quando
 * houver) e as de hoje embaixo — pra "Hoje" não mostrar data de semanas atrás. */
export function TodayTasks({
  tasks,
  isLoading,
  now,
  emptyText,
}: {
  tasks: Task[]
  isLoading: boolean
  now: Date
  emptyText: string
}) {
  const groups = groupTasks(tasks, now)
  if (isLoading) {
    return (
      <section>
        <h2 className={styles.sectionTitle}>Hoje</h2>
        <div className={`${styles.card} ${styles.list}`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.row}>
              <Skeleton width="100%" height={36} />
            </div>
          ))}
        </div>
      </section>
    )
  }
  return (
    <>
      {groups.atrasadas.length > 0 && (
        <section>
          <h2 className={styles.sectionTitle}>
            Atrasadas <small>{plural(groups.atrasadas.length, 'tarefa', 'tarefas')}</small>
          </h2>
          <div className={`${styles.card} ${styles.list}`}>
            {groups.atrasadas.map((task) => (
              <TaskRow key={task.id} task={task} now={now} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className={styles.sectionTitle}>
          Hoje <small>{plural(groups.hoje.length, 'pendente', 'pendentes')}</small>
        </h2>
        <div className={`${styles.card} ${styles.list}`}>
          {groups.hoje.length === 0 ? (
            <p className={styles.empty}>
              {groups.atrasadas.length > 0 ? 'Nada marcado pra hoje.' : emptyText}
            </p>
          ) : (
            groups.hoje.map((task) => <TaskRow key={task.id} task={task} now={now} />)
          )}
        </div>
      </section>
    </>
  )
}
