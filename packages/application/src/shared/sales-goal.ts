// Metas de vendas — uma regra só pra todas as telas (painel de gestão, metas
// do início e ranking), pra o mesmo número não mudar de tela pra tela.

import { currentMonthInBrasilia } from './current-month-in-brasilia'

/** Meta da representação: a dela, ou — sem meta própria — a soma das metas
 * dos membros (null se ninguém tiver meta). */
export function resolveOrganizationGoal(
  organizationGoalCents: number | null | undefined,
  members: readonly { salesGoalCents: number | null }[],
): number | null {
  if (organizationGoalCents !== null && organizationGoalCents !== undefined) {
    return organizationGoalCents
  }
  const goals = members
    .map((member) => member.salesGoalCents)
    .filter((goal): goal is number => goal !== null)
  return goals.length > 0 ? goals.reduce((sum, goal) => sum + goal, 0) : null
}

/** As metas são mensais. Num período menor que o mês (a semana), a meta vira
 * proporcional aos dias: meta × dias do período ÷ dias do mês em que ele
 * começa. Mês inteiro = a própria meta. */
export function goalForPeriod(
  monthlyGoalCents: number | null,
  start: Date,
  end: Date,
): number | null {
  if (monthlyGoalCents === null) return null
  const month = currentMonthInBrasilia(start)
  const periodMs = end.getTime() - start.getTime()
  const monthMs = month.end.getTime() - month.start.getTime()
  if (periodMs >= monthMs) return monthlyGoalCents
  return Math.round((monthlyGoalCents * periodMs) / monthMs)
}
