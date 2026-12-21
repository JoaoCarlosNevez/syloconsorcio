// Início do Vendedor no celular: lead da fila esperando, as tarefas atrasadas
// e as de hoje.

import { useActiveOrganization } from '../../hooks/useOrganization'
import { useTasksQuery } from '../../hooks/useTasks'
import { HomeHeader, OfferCards, TodayTasks } from './HomeParts'
import styles from './Mobile.module.css'
import { useNow } from './MobileUi'
import { PushCard } from './PushCard'

export function SellerHome() {
  const now = useNow()
  const today = new Date(now)
  const { organizationId } = useActiveOrganization()
  const tasks = useTasksQuery(organizationId, { mine: true, status: 'abertas', pageSize: 100 })

  return (
    <main className={styles.content}>
      <HomeHeader now={now} />
      <OfferCards now={now} />

      <PushCard hideWhenOn />

      <TodayTasks
        tasks={tasks.data?.items ?? []}
        isLoading={tasks.isLoading}
        now={today}
        emptyText="Nada pra hoje. Bom momento pra ligar pros leads novos."
      />
    </main>
  )
}
