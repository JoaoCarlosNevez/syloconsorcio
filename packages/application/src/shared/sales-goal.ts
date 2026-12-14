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

/** As metas são mensais. Num período qualquer, a meta é proporcional aos dias
 * de cada mês que ele cobre: meta × dias do período no mês ÷ dias do mês,
 * somado mês a mês. Mês inteiro = a própria meta; semana = 7/dias do mês;
 * dois meses inteiros = o dobro. */
export function goalForPeriod(
  monthlyGoalCents: number | null,
  start: Date,
  end: Date,
): number | null {
  if (monthlyGoalCents === null) return null
  let months = 0
  let cursor = start
  while (cursor.getTime() < end.getTime()) {
    const month = currentMonthInBrasilia(cursor)
    const sliceEnd = Math.min(end.getTime(), month.end.getTime())
    months += (sliceEnd - cursor.getTime()) / (month.end.getTime() - month.start.getTime())
    cursor = new Date(sliceEnd)
  }
  return Math.round(monthlyGoalCents * months)
}
