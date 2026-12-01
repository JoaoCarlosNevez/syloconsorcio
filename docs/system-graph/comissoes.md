# Comissões

Cada **cota vendida** gera **uma comissão** para o vendedor: `% da cota × crédito da cota`.

**Ciclo de vida**

| Etapa | O que acontece |
|---|---|
| Ganho no Comercial | o lead vai para o ADM e as comissões são criadas como `ESTIMATED` (prevista) |
| Ficha salva depois do Ganho | as comissões são atualizadas |
| Lead reaberto | as não pagas são apagadas |
| Dono/Supervisor confirma | `CONFIRMED` |
| Dono/Supervisor marca como paga | `PAID` |

**Data de pagamento.** Toda comissão é paga numa **sexta-feira**, calculada por `expectedPayDateFor` a partir de `wonAt`. Na sexta, um worker avisa por push:
- o vendedor recebe a previsão do dia;
- Dono e Supervisor recebem o total a pagar.

**Telas.** Web em `/app/comissoes` e PWA em `/m/comissoes`. O % é informado por cota na ficha de adesão (ver [adesao.md](adesao.md)).

```mermaid
flowchart LR
  subgraph Front
    CP[ComissoesPage] --> UC[useCommissions]
    CP --> CEM[CommissionEditModal]
    MCP[MobileCommissionsPage] --> UMC[useMobileCommissions] --> UC
    AT[AdhesionTab / MobileAdhesionPage] -->|% por cota| USA[useSaveLeadAdhesion]
    LM[LeadModal / MobileLeadPage] -->|Ganho + confetti| UUL[useUpdateLead]
  end
  UC --> API[commissions-api] -->|GET /commissions/mine, GET /commissions, PATCH /commissions/:id| CR[commissions.route.ts]
  CR --> LUC[ListCommissionsUseCase] & UPC[UpdateCommissionUseCase]
  UPC -->|setQuotaPercent| Q[(lead_adhesion_quotas.commission_percent)]
  USA -->|PUT /leads/:id/adhesion| SLA[SaveLeadAdhesionUseCase] -->|syncLeadCommissions update| P
  UUL -->|PATCH /leads/:id| UL[UpdateLeadUseCase] -->|Ganho→ADM: syncLeadCommissions create / reabrir: deleteUnpaid| P
  LUC & UPC --> P[ICommissionRepository] --> R[DrizzleCommissionRepository] --> T[(commissions)]
  W[worker commission-notices 5 min] --> N[NotifyCommissionsDueUseCase] --> P
  N -->|commission.due| NT[(notifications)] --> PW[worker push-notifications]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:ComissoesPage` | page | `apps/web/src/pages/comissoes/ComissoesPage.tsx:299` | `/app/comissoes`; abas minhas/equipe; Summary com a previsão da sexta |
| `web:CommissionEditModal` | component | `apps/web/src/pages/comissoes/CommissionEditModal.tsx:19` | edita %, data prevista e status |
| `web:MobileCommissionsPage` | page | `apps/web/src/pages/mobile/MobileCommissionsPage.tsx:184` | `/m/comissoes`; ManageSheet para gestor |
| `web:useCommissions` | hook | `apps/web/src/hooks/useCommissions.ts:15` | `useMyCommissionsQuery` :15, `useTeamCommissionsQuery` :24, `useUpdateCommission` :45; key `['commissions']` |
| `web:useMobileCommissions` | hook | `apps/web/src/hooks/useMobileCommissions.ts:23` | minhas/equipe, período, filtros |
| `web:commissions-api` | api-client | `apps/web/src/lib/commissions-api.ts:111` | `listMyCommissions` :111, `listCommissions` :116, `updateCommission` :128, `canManageCommissions` :80 |
| `web:commissions-view` | lib | `apps/web/src/lib/commissions-view.ts:19` | `commissionActions` (botões por status) |
| `web:mobile-commissions` | lib | `apps/web/src/lib/mobile-commissions.ts:57` | `groupCommissions`, `nextStatusActions` :104, `estimateCommissionCents` :144 |
| `web:CelebrationHost` | component | `apps/web/src/components/celebration/CelebrationHost.tsx:25` | confetti; disparado no Ganho (`LeadModal.tsx:1091`, `MobileLeadPage.tsx:677`) |
| `route:GET /commissions/mine` | route | `apps/api/src/routes/commissions.route.ts:116` | só auth + tenant; `?month=YYYY-MM` |
| `route:GET /commissions` | route | `apps/api/src/routes/commissions.route.ts:139` | COMMISSION_MANAGE; filtros `month`, `sellerUserId`, `status` |
| `route:PATCH /commissions/:id` | route | `apps/api/src/routes/commissions.route.ts:168` | COMMISSION_MANAGE; `{percent?, expectedPayDate?, status?}` |
| `uc:ListCommissionsUseCase` | use-case | `packages/application/src/commissions/commission.use-cases.ts:266` | lista + totais (`summarizeCommissions` :115) |
| `uc:UpdateCommissionUseCase` | use-case | `packages/application/src/commissions/commission.use-cases.ts:331` | grava o novo % de volta na ficha (`setQuotaPercent` :396) |
| `uc:NotifyCommissionsDueUseCase` | use-case | `packages/application/src/commissions/commission.use-cases.ts:423` | sexta, 08–12 h de Brasília; `commission.due` com dedupe por usuário/dia |
| `domain:syncLeadCommissions` | domain-rule | `packages/application/src/commissions/commission.use-cases.ts:161` | `create` no Ganho / `update` na ficha; as pagas nunca mudam |
| `domain:applyCommissionPercentRule` | domain-rule | `packages/application/src/commissions/commission.use-cases.ts:220` | o vendedor não altera o % de cota já confirmada |
| `domain:canManageCommissions` | domain-rule | `packages/application/src/commissions/commission.use-cases.ts:82` | |
| `domain:commission-dates` | domain-rule | `packages/application/src/commissions/commission-dates.ts:35` | `expectedPayDateFor` (sexta), `nextPayDate` :42, `monthRange` :49 |
| `port:ICommissionRepository` | port | `packages/application/src/ports/commission.repository.ts:70` | `deleteUnpaid` :88, `listUnpaidDueBy` :95, `setQuotaPercent` :98 |
| `repo:DrizzleCommissionRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-commission.repository.ts:70` | |
| `table:commissions` | table | `packages/infrastructure/src/database/schema/commissions.ts:32` | único por (lead, cota); migração `0050_commissions.sql` |
| `worker:commission-notices` | worker | `apps/api/src/workers/commission-notices.ts:15` | a cada 5 min + tick ao subir; iniciado em `main.ts:221` |
| `perm:COMMISSION_MANAGE` | permission | `packages/domain/src/auth/permission.ts:59` | `commission.manage`: Dono (todas) + Supervisor (`permissions.ts:41`) |

## Arestas

- `web:ComissoesPage` → `web:useCommissions` (uses)
- `web:ComissoesPage` → `web:CommissionEditModal` (renders)
- `web:ComissoesPage` → `web:commissions-view` (uses)
- `web:CommissionEditModal` → `web:adhesion-checklist` (uses)
- `web:MobileCommissionsPage` → `web:useMobileCommissions` (uses)
- `web:MobileCommissionsPage` → `web:mobile-commissions` (uses)
- `web:useMobileCommissions` → `web:useCommissions` (uses)
- `web:useMobileAdhesion` → `web:mobile-commissions` (uses)
- `web:AdhesionTab` → `web:adhesion-checklist` (uses)
- `web:LeadModal` → `web:CelebrationHost` (emits)
- `web:MobileLeadPage` → `web:CelebrationHost` (emits)
- `web:MobileLeadPage` → `web:useMobileLead` (uses)
- `web:useCommissions` → `web:commissions-api` (calls)
- `web:useCommissions` → `route:GET /commissions/mine` (http)
- `web:useCommissions` → `route:GET /commissions` (http)
- `web:useCommissions` → `route:PATCH /commissions/:id` (http)
- `route:GET /commissions/mine` → `uc:ListCommissionsUseCase` (executes)
- `route:GET /commissions` → `uc:ListCommissionsUseCase` (executes)
- `route:PATCH /commissions/:id` → `uc:UpdateCommissionUseCase` (executes)
- `route:GET /commissions` → `perm:COMMISSION_MANAGE` (requires)
- `route:PATCH /commissions/:id` → `perm:COMMISSION_MANAGE` (requires)
- `uc:ListCommissionsUseCase` → `port:ICommissionRepository` (depends)
- `uc:ListCommissionsUseCase` → `domain:commission-dates` (uses)
- `uc:UpdateCommissionUseCase` → `port:ICommissionRepository` (depends)
- `uc:UpdateCommissionUseCase` → `domain:canManageCommissions` (uses)
- `uc:UpdateLeadUseCase` → `domain:syncLeadCommissions` (calls)
- `uc:UpdateLeadUseCase` → `port:ICommissionRepository` (depends)
- `uc:SaveLeadAdhesionUseCase` → `domain:syncLeadCommissions` (calls)
- `uc:SaveLeadAdhesionUseCase` → `domain:applyCommissionPercentRule` (uses)
- `uc:GetLeadAdhesionUseCase` → `port:ICommissionRepository` (depends)
- `domain:syncLeadCommissions` → `port:ICommissionRepository` (depends)
- `domain:syncLeadCommissions` → `domain:commission-dates` (uses)
- `domain:applyCommissionPercentRule` → `domain:canManageCommissions` (uses)
- `worker:commission-notices` → `uc:NotifyCommissionsDueUseCase` (executes)
- `lib:main.ts` → `worker:commission-notices` (triggers)
- `uc:NotifyCommissionsDueUseCase` → `port:ICommissionRepository` (depends)
- `uc:NotifyCommissionsDueUseCase` → `port:IMembershipRepository` (depends)
- `uc:NotifyCommissionsDueUseCase` → `port:INotificationRepository` (emits)
- `repo:DrizzleCommissionRepository` → `port:ICommissionRepository` (implements)
- `repo:DrizzleCommissionRepository` → `table:commissions` (writes)
- `repo:DrizzleCommissionRepository` → `table:lead_adhesion_quotas` (writes)

## Permissões

- `commission.manage` (`COMMISSION_MANAGE`) é dada ao Dono (que tem todas) e ao Supervisor.
- Na API:
  - `GET /commissions` e `PATCH /commissions/:id` usam `requirePermission`;
  - `UpdateCommissionUseCase` checa de novo (`commission.use-cases.ts:338`).
- `GET /commissions/mine` não exige permissão: cada um vê as suas.
- Trava do %: o vendedor não altera o % de uma cota já confirmada.
  - No servidor: `applyCommissionPercentRule`, chamado em `SaveLeadAdhesionUseCase`.
  - Na UI: `isCommissionLocked`.
  - Quem tem `commission.manage` sempre pode alterar.
- No front, a visão de equipe aparece com `canManageCommissions(membership)` (`commissions-api.ts:80`).

## Eventos / workers

- **Ganho** (`update-lead.use-case.ts:215`): o lead Comercial ganho vai para o ADM, e `syncLeadCommissions` cria uma comissão por cota da ficha (`mode: 'create'`).
- **Reabrir** (`update-lead.use-case.ts:273`): `deleteUnpaid` apaga as comissões ainda não pagas.
- **Ficha salva depois do Ganho** (`lead-adhesion.use-cases.ts:176`): sincroniza as comissões (`mode: 'update'`). Cota removida só apaga a comissão se ainda for estimativa.
- **PATCH de comissão** com `percent`: grava o mesmo % na cota da ficha (`setQuotaPercent`).
- **Notificação `commission.due`**:
  - é gerada pelo worker `commission-notices` na sexta, depois das 08:00 (Brasília);
  - não duplica, porque usa `dedupe_key`;
  - é **só push**, filtrada do sininho (`drizzle-notification.repository.ts:30`);
  - o deep link é `/m/comissoes` (`push-message.ts:118`);
  - a preferência fica em `notification-preferences.ts:21`.
- **Invalidação de cache**: as mutações de lead e de ficha no front invalidam `['commissions']` (`useLeads.ts`).

## Para mudar X, toque em…

- **Regra da sexta / data prevista**: `commission-dates.ts` (`expectedPayDateFor`, `nextPayDate`). No front: `formatPayDate` (`commissions-api.ts:89`) e os cards da previsão.
- **Valor da comissão**:
  - servidor: `commissionAmountCents` (`commission.use-cases.ts:78`);
  - estimativa no PWA: `estimateCommissionCents` (`mobile-commissions.ts:144`).
- **Quando as comissões nascem/somem**: `syncLeadCommissions` + `update-lead.use-case.ts:215`, `update-lead.use-case.ts:273` e `lead-adhesion.use-cases.ts:176`.
- **Quem gerencia**: `COMMISSION_MANAGE` em `apps/api/src/auth/permissions.ts`, mais `canManageCommissions` no application e no web.
- **Transições de status/botões**: `commissionActions` (`commissions-view.ts:19`) e `nextStatusActions` (`mobile-commissions.ts:104`). Validação em `UpdateCommissionUseCase`.
- **Aviso de sexta** (horário/texto): `COMMISSION_NOTICE_HOUR` / `COMMISSION_NOTICE_UNTIL_HOUR` (`commission.use-cases.ts:407`), `push-message.ts` e o intervalo em `workers/commission-notices.ts:13`.
- **Coluna nova**, nesta ordem:
  1. `schema/commissions.ts` + nova migração;
  2. `ports/commission.repository.ts`;
  3. `drizzle-commission.repository.ts`;
  4. `CommissionView` (`commission.use-cases.ts:43`);
  5. `commissions-api.ts` (tipos).
