# Pós-venda e ADM (backoffice)

Os dois funis de sistema que vêm depois do Ganho comercial. Eles usam a mesma `KanbanPage` e as mesmas rotas de leads e funis.

| | ADM (`/app/adm`, `BACKOFFICE`) | Pós-venda (`/app/pos-venda`, `POST_SALE`) |
|---|---|---|
| Etapas | `BACKOFFICE_FUNNEL_STAGES` (`system-funnels.ts:35`) | `POST_SALE_FUNNEL_STAGES` (`system-funnels.ts:48`) |
| Checklist | `funnel-checklists.ts:20` | `funnel-checklists.ts:32` |
| SELLER | só acompanha (`assertCanChangeLeadsInFunnel`) | edita |
| Ganho | exige o checklist completo e copia para o Pós-venda | — |
| Extra | — | cobrança mensal: worker + tarefa automática + Pagou/Não pagou |
| Setor do chat | `adm` | `pos_venda` (`SECTOR_BY_FUNNEL_KIND`) |

```mermaid
flowchart LR
  W[worker post-sale-payments 1h] --> G[GeneratePostSalePaymentTasksUseCase] --> P[IPostSalePaymentRepository] --> R[DrizzlePostSalePaymentRepository]
  R -->|lê| Q[(lead_adhesion_quotas.installment_due_day)]
  R -->|insere auto_key| T[(tasks)]
  FCT[FunnelChecklistTab] & MLP[MobileLeadPage] --> H[useAnswerInstallmentPayment] -->|POST /leads/:id/installment-payment| LR[leads.route.ts]
  LR --> A[AnswerInstallmentPaymentUseCase]
  A --> P
  A -->|Pagou: marca parcela| TOG[ToggleLeadChecklistItemUseCase]
  A -->|Em dia / Atrasado| UL[UpdateLeadUseCase]
  T -->|lembretes| PW[worker push-notifications]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:useAnswerInstallmentPayment` | hook | `apps/web/src/hooks/useLeads.ts:275` | invalida checklist, leads, tasks, funis e dashboard |
| `route:POST /leads/:id/installment-payment` | route | `apps/api/src/routes/leads.route.ts:677` | `{paid:boolean}`; LEAD_UPDATE |
| `uc:AnswerInstallmentPaymentUseCase` | use-case | `packages/application/src/leads/post-sale-payments.use-cases.ts:119` | só POST_SALE aberto; Pagou/Não pagou |
| `uc:GeneratePostSalePaymentTasksUseCase` | use-case | `packages/application/src/leads/post-sale-payments.use-cases.ts:76` | `autoKey` `post_sale_payment:<lead>:<AAAA-MM>` |
| `port:IPostSalePaymentRepository` | port | `packages/application/src/ports/post-sale-payment.repository.ts:33` | |
| `repo:DrizzlePostSalePaymentRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-post-sale-payment.repository.ts:14` | `listOpenLeadsWithDueDay` :17, `createAutoTask` :48, `deleteOrphanAutoTasks` :67 |
| `worker:post-sale-payments` | worker | `apps/api/src/workers/post-sale-payments.ts:14` | a cada 1 h + tick ao subir |

## Arestas

- `web:FunnelChecklistTab` → `web:useAnswerInstallmentPayment` (uses)
- `web:useMobileLead` → `web:useAnswerInstallmentPayment` (uses)
- `web:useAnswerInstallmentPayment` → `web:leads-api` (calls)
- `web:useAnswerInstallmentPayment` → `route:POST /leads/:id/installment-payment` (http)
- `route:POST /leads/:id/installment-payment` → `perm:LEAD_UPDATE` (requires)
- `route:POST /leads/:id/installment-payment` → `uc:AnswerInstallmentPaymentUseCase` (executes)
- `uc:AnswerInstallmentPaymentUseCase` → `port:IPostSalePaymentRepository` (depends)
- `uc:AnswerInstallmentPaymentUseCase` → `uc:ToggleLeadChecklistItemUseCase` (calls)
- `uc:AnswerInstallmentPaymentUseCase` → `uc:UpdateLeadUseCase` (calls)
- `uc:AnswerInstallmentPaymentUseCase` → `domain:resolveLeadScope` (uses)
- `uc:GetLeadChecklistUseCase` → `port:IPostSalePaymentRepository` (depends)
- `worker:post-sale-payments` → `uc:GeneratePostSalePaymentTasksUseCase` (executes)
- `uc:GeneratePostSalePaymentTasksUseCase` → `port:IPostSalePaymentRepository` (depends)
- `repo:DrizzlePostSalePaymentRepository` → `port:IPostSalePaymentRepository` (implements)
- `repo:DrizzlePostSalePaymentRepository` → `table:tasks` (writes)
- `repo:DrizzlePostSalePaymentRepository` → `table:lead_adhesion_quotas` (reads)
- `repo:DrizzlePostSalePaymentRepository` → `table:leads` (reads)
- `repo:DrizzlePostSalePaymentRepository` → `table:funnels` (reads)
- `repo:DrizzlePostSalePaymentRepository` → `table:organizations` (reads)

Também fazem parte desta cadeia, mas estão nos outros mapas:
- `KanbanPage`, `LeadModal` e `FunnelChecklistTab`: [funis-kanban.md](funis-kanban.md) e [leads.md](leads.md).
- `MobileLeadPage`: o card de parcela pendente e `m.answerPayment` (`MobileLeadPage.tsx:404-424`).

## Permissões

- A rota exige `LEAD_UPDATE`, e o escopo do lead é checado por `resolveLeadScope`.
- Fora do Pós-venda, ou com o card já ganho/perdido, a resposta é `ValidationError` (400).
- O worker varre todas as organizações e não checa permissão.
- O SELLER no ADM é bloqueado por `assertCanChangeLeadsInFunnel`. A UI espelha isso com `isFollowOnly` (`KanbanPage.tsx:722`, `LeadModal.tsx:1051`, `useMobileLead.ts:64`).

## Eventos

- **Activity log**: `lead.installment_paid` ou `lead.installment_late` (`post-sale-payments.use-cases.ts:161`), além dos logs do toggle e do UpdateLead.
- **Tarefa automática**: é inserida direto pelo repositório, sem `CreateTaskUseCase`. Por isso não gera `task.assigned`. Os lembretes `task.due_soon` / `task.overdue` saem do worker de push (ver [notificacoes-push.md](notificacoes-push.md)).
- **Limpeza**: `deleteOrphanAutoTasks` apaga as tarefas abertas de cards que saíram do Pós-venda.
- **Dashboard de gestão**: lê `postSale.lateCount` (ver [dashboard-ranking-metas.md](dashboard-ranking-metas.md)).

## Para mudar X, toque em…

- **Dia/título da tarefa de cobrança** → `paymentTaskDay` e o bloco de criação em `post-sale-payments.use-cases.ts:67-104`.
- **Frequência** → `POST_SALE_PAYMENTS_INTERVAL_MS` em `workers/post-sale-payments.ts:12`.
- **Etapas "Em dia" / "Atrasado"** → são buscadas pelo nome em `post-sale-payments.use-cases.ts:186` e `:196`. Se mudar o nome em `system-funnels.ts`, atualize esses dois pontos.
- **Origem do vencimento** → query em `drizzle-post-sale-payment.repository.ts:17-45` (cota de position 1).
- **UI Pagou/Não pagou** → `FunnelChecklistTab.tsx:111-136` e `MobileLeadPage.tsx:404-424`.
