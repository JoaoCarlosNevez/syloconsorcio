# Funis e Kanban

O kanban (`KanbanPage`) é a mesma tela para os três funis:

| Rota | Funil |
|---|---|
| `/app/comercial` (e `/app/kanban`) | funil do usuário (COMMERCIAL) |
| `/app/adm` | `systemFunnel="BACKOFFICE"` |
| `/app/pos-venda` | `systemFunnel="POST_SALE"` |

Os funis de sistema não têm rota própria: nascem sob demanda em `ensureSystemFunnel`, chamado no **Ganho**. O checklist de cada funil fica em `funnel-checklists.ts`.

Ver também [leads.md](leads.md), que cobre os cards, e [pos-venda.md](pos-venda.md), que cobre a cobrança mensal.

```mermaid
flowchart LR
  R["router /app/comercial | /app/adm | /app/pos-venda"] --> KP[KanbanPage]
  KP --> UF[useFunnelsQuery] --> FA[funnels-api] -->|GET /funnels| FR[funnels.route.ts]
  CFG[ConfigPage] --> FS[FunnelsSection] --> UF
  KP --> LM[LeadModal] --> FCT[FunnelChecklistTab] --> ULC[useLeadChecklistQuery / useSetLeadChecklistItem] -->|/leads/:id/checklist| LR[leads.route.ts]
  FR --> FUC[Create/Update/Delete/ListFunnel UC] --> FRepo[DrizzleFunnelRepository] --> T[(funnels / funnel_stages)]
  LR --> CUC[Get/ToggleLeadChecklist UC] --> CRepo[DrizzleLeadChecklistRepository] --> T2[(lead_checklist_items)]
  CUC -->|moveTo| UL[UpdateLeadUseCase]
  UL -->|Ganho| SF[ensureSystemFunnel + duplicateLeadRecord + copyLeadAdhesion]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:FunnelsSection` | component | `apps/web/src/pages/config/FunnelsSection.tsx:349` | Configurações → Funis |
| `web:FunnelChecklistTab` | component | `apps/web/src/pages/kanban/FunnelChecklistTab.tsx:15` | aba Checklist do LeadModal (ADM / Pós-venda) |
| `web:useFunnelsQuery` | hook | `apps/web/src/hooks/useFunnels.ts:18` | → `listFunnels` |
| `web:useCreateFunnel` | hook | `apps/web/src/hooks/useFunnels.ts:26` | |
| `web:useUpdateFunnel` | hook | `apps/web/src/hooks/useFunnels.ts:36` | |
| `web:useDeleteFunnel` | hook | `apps/web/src/hooks/useFunnels.ts:47` | |
| `web:useLeadChecklistQuery` | hook | `apps/web/src/hooks/useLeads.ts:248` | → `getLeadChecklist` |
| `web:useSetLeadChecklistItem` | hook | `apps/web/src/hooks/useLeads.ts:260` | → `setLeadChecklistItem` |
| `web:funnels-api` | api-client | `apps/web/src/lib/funnels-api.ts:69` | `listFunnels` :69, `createFunnel` :73, `updateFunnel` :80, `deleteFunnel` :88; `sortFunnels` :26 |
| `web:stage-colors` | lib | `apps/web/src/lib/stage-colors.ts` | cores das etapas |
| `route:GET /funnels` | route | `apps/api/src/routes/funnels.route.ts:95` | só auth + tenant |
| `route:POST /funnels` | route | `apps/api/src/routes/funnels.route.ts:104` | ORGANIZATION_UPDATE |
| `route:PATCH /funnels/:id` | route | `apps/api/src/routes/funnels.route.ts:132` | ORGANIZATION_UPDATE |
| `route:DELETE /funnels/:id` | route | `apps/api/src/routes/funnels.route.ts:163` | ORGANIZATION_UPDATE |
| `route:GET /leads/:id/checklist` | route | `apps/api/src/routes/leads.route.ts:714` | LEAD_READ |
| `route:PUT /leads/:id/checklist/:itemKey` | route | `apps/api/src/routes/leads.route.ts:736` | LEAD_UPDATE |
| `uc:ListFunnelsUseCase` | use-case | `packages/application/src/funnels/list-funnels.use-case.ts:10` | |
| `uc:CreateFunnelUseCase` | use-case | `packages/application/src/funnels/create-funnel.use-case.ts:19` | |
| `uc:UpdateFunnelUseCase` | use-case | `packages/application/src/funnels/update-funnel.use-case.ts:24` | trava as etapas fixas (`hasFixedStages`) |
| `uc:DeleteFunnelUseCase` | use-case | `packages/application/src/funnels/delete-funnel.use-case.ts:17` | |
| `uc:GetLeadChecklistUseCase` | use-case | `packages/application/src/leads/lead-checklist.use-cases.ts:71` | no POST_SALE preenche `pendingPayment` |
| `uc:ToggleLeadChecklistItemUseCase` | use-case | `packages/application/src/leads/lead-checklist.use-cases.ts:107` | item com `moveTo` → chama UpdateLead |
| `domain:system-funnels` | domain-rule | `packages/application/src/funnels/system-funnels.ts:33` | ADM :33/:35, POST_SALE :43/:48 |
| `domain:ensureSystemFunnel` | domain-rule | `packages/application/src/funnels/system-funnels.ts:62` | cria ADM/Pós-venda sob demanda |
| `domain:nextFunnelKindOnWin` | domain-rule | `packages/application/src/funnels/system-funnels.ts:79` | COMMERCIAL→BACKOFFICE→POST_SALE |
| `domain:hasFixedStages` | domain-rule | `packages/application/src/funnels/system-funnels.ts:86` | |
| `domain:assertCanChangeLeadsInFunnel` | domain-rule | `packages/application/src/funnels/system-funnels.ts:91` | SELLER não altera lead no ADM |
| `domain:FUNNEL_CHECKLISTS` | domain-rule | `packages/application/src/funnels/funnel-checklists.ts:19` | `checklistFor` :50 |
| `domain:DEFAULT_FUNNEL_NAME` | domain-rule | `packages/application/src/funnels/default-funnel.ts:9` | "Comercial" |
| `port:IFunnelRepository` | port | `packages/application/src/ports/funnel.repository.ts:79` | |
| `port:ILeadChecklistRepository` | port | `packages/application/src/ports/lead-checklist.repository.ts:11` | |
| `repo:DrizzleFunnelRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-funnel.repository.ts:39` | |
| `repo:DrizzleLeadChecklistRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-lead-checklist.repository.ts:15` | |
| `table:funnels` | table | `packages/infrastructure/src/database/schema/funnels.ts:29` | coluna `kind`; índice único por kind de sistema |
| `table:funnel_stages` | table | `packages/infrastructure/src/database/schema/funnel-stages.ts:16` | |
| `table:lead_checklist_items` | table | `packages/infrastructure/src/database/schema/lead-checklist.ts:13` | |
| `perm:ORGANIZATION_UPDATE` | permission | `packages/domain/src/auth/permission.ts:35` | |

## Arestas

- `web:KanbanPage` → `web:useFunnelsQuery` (uses)
- `web:FunnelsSection` → `web:useFunnelsQuery` (uses)
- `web:FunnelsSection` → `web:useCreateFunnel` (uses)
- `web:FunnelsSection` → `web:useUpdateFunnel` (uses)
- `web:FunnelsSection` → `web:useDeleteFunnel` (uses)
- `web:LeadModal` → `web:FunnelChecklistTab` (renders)
- `web:FunnelChecklistTab` → `web:useLeadChecklistQuery` (uses)
- `web:FunnelChecklistTab` → `web:useSetLeadChecklistItem` (uses)
- `web:MobileLeadsPage` → `web:useFunnelsQuery` (uses)
- `web:useFunnelsQuery` → `web:funnels-api` (calls)
- `web:useFunnelsQuery` → `route:GET /funnels` (http)
- `web:useCreateFunnel` → `route:POST /funnels` (http)
- `web:useUpdateFunnel` → `route:PATCH /funnels/:id` (http)
- `web:useDeleteFunnel` → `route:DELETE /funnels/:id` (http)
- `web:useLeadChecklistQuery` → `route:GET /leads/:id/checklist` (http)
- `web:useSetLeadChecklistItem` → `route:PUT /leads/:id/checklist/:itemKey` (http)
- `route:GET /funnels` → `uc:ListFunnelsUseCase` (executes)
- `route:POST /funnels` → `uc:CreateFunnelUseCase` (executes)
- `route:PATCH /funnels/:id` → `uc:UpdateFunnelUseCase` (executes)
- `route:DELETE /funnels/:id` → `uc:DeleteFunnelUseCase` (executes)
- `route:POST /funnels` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:PATCH /funnels/:id` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:DELETE /funnels/:id` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:GET /leads/:id/checklist` → `uc:GetLeadChecklistUseCase` (executes)
- `route:PUT /leads/:id/checklist/:itemKey` → `uc:ToggleLeadChecklistItemUseCase` (executes)
- `route:GET /leads/:id/checklist` → `perm:LEAD_READ` (requires)
- `route:PUT /leads/:id/checklist/:itemKey` → `perm:LEAD_UPDATE` (requires)
- `uc:ListFunnelsUseCase` → `port:IFunnelRepository` (depends)
- `uc:CreateFunnelUseCase` → `port:IFunnelRepository` (depends)
- `uc:UpdateFunnelUseCase` → `port:IFunnelRepository` (depends)
- `uc:DeleteFunnelUseCase` → `port:IFunnelRepository` (depends)
- `uc:UpdateFunnelUseCase` → `domain:hasFixedStages` (uses)
- `uc:GetLeadChecklistUseCase` → `port:ILeadChecklistRepository` (depends)
- `uc:GetLeadChecklistUseCase` → `domain:FUNNEL_CHECKLISTS` (uses)
- `uc:ToggleLeadChecklistItemUseCase` → `port:ILeadChecklistRepository` (depends)
- `uc:ToggleLeadChecklistItemUseCase` → `uc:UpdateLeadUseCase` (calls)
- `uc:ToggleLeadChecklistItemUseCase` → `domain:assertCanChangeLeadsInFunnel` (requires)
- `uc:UpdateLeadUseCase` → `domain:FUNNEL_CHECKLISTS` (uses)
- `uc:UpdateLeadUseCase` → `domain:nextFunnelKindOnWin` (uses)
- `uc:UpdateLeadUseCase` → `domain:ensureSystemFunnel` (calls)
- `uc:UpdateLeadUseCase` → `domain:assertCanChangeLeadsInFunnel` (requires)
- `uc:CreateLeadUseCase` → `domain:assertCanChangeLeadsInFunnel` (requires)
- `uc:DuplicateLeadUseCase` → `domain:assertCanChangeLeadsInFunnel` (requires)
- `uc:UpdateLeadUseCase` → `port:IFunnelRepository` (depends)
- `domain:ensureSystemFunnel` → `domain:system-funnels` (uses)
- `repo:DrizzleFunnelRepository` → `port:IFunnelRepository` (implements)
- `repo:DrizzleFunnelRepository` → `table:funnels` (writes)
- `repo:DrizzleFunnelRepository` → `table:funnel_stages` (writes)
- `repo:DrizzleLeadChecklistRepository` → `port:ILeadChecklistRepository` (implements)
- `repo:DrizzleLeadChecklistRepository` → `table:lead_checklist_items` (writes)

## Permissões

- `GET /funnels`: qualquer membro autenticado. Criar, editar e excluir funil exigem `ORGANIZATION_UPDATE` (`funnels.route.ts:78`).
- Checklist: `LEAD_READ` para ler e `LEAD_UPDATE` para marcar.
- **ADM**: SELLER só acompanha, sem alterar (`assertCanChangeLeadsInFunnel`). A UI espelha isso com `isFollowOnly` (`KanbanPage.tsx:722`, `LeadModal.tsx:1051`).

## Eventos

- **Activity log**:
  - `funnel.created` / `funnel.updated` / `funnel.deleted`;
  - `lead.checklist_checked` / `lead.checklist_unchecked`.
- **Ganho**: `UpdateLeadUseCase` (`update-lead.use-case.ts:155-257`) faz o avanço automático:
  - no ADM, só ganha com o checklist completo (`checklistFor`);
  - o lead ganho é **copiado** para o próximo funil (`duplicateLeadRecord` + `copyLeadAdhesion`), com log `lead.duplicated`.

## Para mudar X, toque em…

- **Etapas fixas do ADM/Pós-venda** → `system-funnels.ts` (:35, :48). Funis que já existem no banco precisam de migração.
- **Itens do checklist ou etapa destino (`moveTo`)** → `funnel-checklists.ts:19` + `FunnelChecklistTab.tsx`.
- **Para onde o Ganho leva o lead** → `nextFunnelKindOnWin` (`system-funnels.ts:79`) + `update-lead.use-case.ts:202`.
- **Quem cria/edita funis** → `funnels.route.ts:78` (permissão) + `ConfigPage` (aba Funis).
- **Funil padrão de organização nova** → `default-funnel.ts`.
