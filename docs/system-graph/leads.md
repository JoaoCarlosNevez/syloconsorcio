# Leads

Cobre o CRUD de leads, comentários, histórico, duplicação, propostas com link público (`/p/:token`) e a fila de distribuição (ofertas).
Funis e checklist estão em [funis-kanban.md](funis-kanban.md); a ficha de adesão, em [adesao.md](adesao.md); o webhook de entrada, em [integracoes-webhooks-email.md](integracoes-webhooks-email.md).

```mermaid
flowchart LR
  subgraph Web["/app"]
    KP[KanbanPage] --> LM[LeadModal]
    KP --> CLM[CreateLeadModal]
    LOP[LeadOfferPrompt]
    FS[FilaSection]
    PPP["PublicProposalPage /p/:token"]
  end
  subgraph PWA["/m"]
    MLs[MobileLeadsPage]
    MNL[MobileNewLeadPage]
    MLP[MobileLeadPage] --> UML[useMobileLead]
    MLP --> MLES[MobileLeadEditSheet]
    MOP[MobileOfferPage]
  end
  KP & LM & CLM & MLs & MNL & UML & MLES --> UL[useLeads.ts] --> LA[leads-api]
  LOP & MOP & FS --> ULQ[useLeadQueue] --> LQA[lead-queue-api]
  PPP --> UPP[usePublicProposalQuery] --> LA
  LA -->|HTTP| LR[leads.route.ts]
  LA -->|HTTP| PR[public-proposals.route.ts]
  LQA -->|HTTP| QR[lead-queue.route.ts]
  LR --> UCs[use cases leads/*] --> LRepo[DrizzleLeadRepository] --> T1[(leads / lead_comments / lead_assignment_history)]
  UCs --> PRepo[DrizzleLeadProposalRepository] --> T2[(lead_proposals)]
  QR --> QUC[RespondLeadOffer / OfferLeadToQueue] --> QRepo[DrizzleLeadQueueRepository] --> T3[(lead_queue_settings / lead_queue_members / lead_offers)]
  W[worker lead-offer-expiry] --> QUC
  QUC -->|lead.offered| N[(notifications)]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:KanbanPage` | page | `apps/web/src/pages/kanban/KanbanPage.tsx:620` | `/app/comercial`, `/app/kanban`, `/app/adm`, `/app/pos-venda` |
| `web:LeadModal` | component | `apps/web/src/pages/kanban/LeadModal.tsx:945` | detalhe do lead: abas, histórico, propostas |
| `web:CreateLeadModal` | component | `apps/web/src/pages/kanban/CreateLeadModal.tsx:36` | |
| `web:PublicProposalPage` | page | `apps/web/src/pages/proposta/PublicProposalPage.tsx:161` | pública, `/p/:token` |
| `web:LeadOfferPrompt` | component | `apps/web/src/components/lead-offers/LeadOfferPrompt.tsx:48` | montado em `ProtectedRoute.tsx:46` (só `/app`) |
| `web:FilaSection` | component | `apps/web/src/pages/config/FilaSection.tsx:38` | Configurações → Fila |
| `web:MobileLeadsPage` | page | `apps/web/src/pages/mobile/MobileLeadsPage.tsx:40` | `/m/leads` |
| `web:MobileNewLeadPage` | page | `apps/web/src/pages/mobile/MobileNewLeadPage.tsx:20` | `/m/leads/novo` |
| `web:MobileLeadPage` | page | `apps/web/src/pages/mobile/MobileLeadPage.tsx:134` | `/m/leads/:id` |
| `web:MobileLeadEditSheet` | component | `apps/web/src/pages/mobile/MobileLeadEditSheet.tsx:38` | usa `lib/mobile-lead-edit.ts` |
| `web:MobileOfferPage` | page | `apps/web/src/pages/mobile/MobileOfferPage.tsx:17` | `/m/oferta/:offerId` (deep link do push) |
| `web:useMobileLead` | hook | `apps/web/src/hooks/useMobileLead.ts:33` | agrega os hooks de lead; `markWon` |
| `web:useLeadsQuery` | hook | `apps/web/src/hooks/useLeads.ts:40` | → `listLeads` |
| `web:useLeadQuery` | hook | `apps/web/src/hooks/useLeads.ts:63` | → `getLead` |
| `web:useCreateLead` | hook | `apps/web/src/hooks/useLeads.ts:71` | → `createLead` |
| `web:useUpdateLead` | hook | `apps/web/src/hooks/useLeads.ts:82` | → `updateLead`; invalida `['commissions']` |
| `web:useDeleteLead` | hook | `apps/web/src/hooks/useLeads.ts:99` | → `deleteLead` |
| `web:useDuplicateLead` | hook | `apps/web/src/hooks/useLeads.ts:110` | → `duplicateLead` |
| `web:useLeadHistoryQuery` | hook | `apps/web/src/hooks/useLeads.ts:126` | → `getLeadHistory` |
| `web:useCreateLeadComment` | hook | `apps/web/src/hooks/useLeads.ts:134` | → `createLeadComment` |
| `web:useLeadProposalsQuery` | hook | `apps/web/src/hooks/useLeads.ts:148` | → `listLeadProposals` |
| `web:useShareLeadProposal` | hook | `apps/web/src/hooks/useLeads.ts:222` | → `shareLeadProposal` |
| `web:useCreateLeadProposal` | hook | `apps/web/src/hooks/useLeads.ts:233` | → `createLeadProposal` |
| `web:usePublicProposalQuery` | hook | `apps/web/src/hooks/usePublicProposal.ts:9` | → `getPublicProposal` |
| `web:useMyLeadOffersQuery` | hook | `apps/web/src/hooks/useLeadQueue.ts:29` | |
| `web:useRespondLeadOffer` | hook | `apps/web/src/hooks/useLeadQueue.ts:40` | accept/decline |
| `web:useLeadQueueQuery` | hook | `apps/web/src/hooks/useLeadQueue.ts:57` | |
| `web:useUpdateLeadQueue` | hook | `apps/web/src/hooks/useLeadQueue.ts:66` | |
| `web:leads-api` | api-client | `apps/web/src/lib/leads-api.ts:118` | `listLeads` :118 … `getPublicProposal` :425; `proposalShareUrl` :405 |
| `web:lead-queue-api` | api-client | `apps/web/src/lib/lead-queue-api.ts:44` | get/update queue, mine, accept :59, decline :70 |
| `route:GET /leads` | route | `apps/api/src/routes/leads.route.ts:388` | LEAD_READ (+ LEAD_MANAGE_LOST/LEAD_ASSIGN inline) |
| `route:POST /leads` | route | `apps/api/src/routes/leads.route.ts:447` | LEAD_CREATE |
| `route:GET /leads/:id` | route | `apps/api/src/routes/leads.route.ts:488` | LEAD_READ |
| `route:GET /leads/:id/history` | route | `apps/api/src/routes/leads.route.ts:512` | LEAD_READ |
| `route:POST /leads/:id/comments` | route | `apps/api/src/routes/leads.route.ts:536` | LEAD_UPDATE |
| `route:POST /leads/:id/duplicate` | route | `apps/api/src/routes/leads.route.ts:566` | LEAD_CREATE |
| `route:POST /leads/:id/proposals/:proposalId/share` | route | `apps/api/src/routes/leads.route.ts:880` | LEAD_READ |
| `route:GET /leads/:id/proposals` | route | `apps/api/src/routes/leads.route.ts:908` | LEAD_READ |
| `route:POST /leads/:id/proposals` | route | `apps/api/src/routes/leads.route.ts:932` | LEAD_UPDATE |
| `route:PATCH /leads/:id` | route | `apps/api/src/routes/leads.route.ts:975` | LEAD_UPDATE (+ LEAD_ASSIGN :992, LEAD_MANAGE_LOST :1005) |
| `route:DELETE /leads/:id` | route | `apps/api/src/routes/leads.route.ts:1051` | LEAD_DELETE |
| `route:GET /public/proposals/:token` | route | `apps/api/src/routes/public-proposals.route.ts:55` | pública |
| `route:GET /lead-queue` | route | `apps/api/src/routes/lead-queue.route.ts:109` | LEAD_QUEUE_MANAGE |
| `route:PUT /lead-queue` | route | `apps/api/src/routes/lead-queue.route.ts:128` | LEAD_QUEUE_MANAGE |
| `route:GET /lead-offers/mine` | route | `apps/api/src/routes/lead-queue.route.ts:169` | LEAD_READ |
| `route:POST /lead-offers/push-response` | route | `apps/api/src/routes/lead-queue.route.ts:184` | sem auth; token assinado (`apps/api/src/lib/push-action-tokens.ts`) |
| `route:POST /lead-offers/:id/:action` | route | `apps/api/src/routes/lead-queue.route.ts:220` | `accept` / `decline` (loop); LEAD_READ |
| `uc:ListLeadsUseCase` | use-case | `packages/application/src/leads/list-leads.use-case.ts:33` | escopo via `resolveLeadScope` |
| `uc:CreateLeadUseCase` | use-case | `packages/application/src/leads/create-lead.use-case.ts:39` | |
| `uc:GetLeadUseCase` | use-case | `packages/application/src/leads/get-lead.use-case.ts:14` | |
| `uc:GetLeadHistoryUseCase` | use-case | `packages/application/src/leads/get-lead-history.use-case.ts:73` | lê activity_log |
| `uc:CreateLeadCommentUseCase` | use-case | `packages/application/src/leads/create-lead-comment.use-case.ts:20` | |
| `uc:DuplicateLeadUseCase` | use-case | `packages/application/src/leads/duplicate-lead.use-case.ts:23` | |
| `uc:UpdateLeadUseCase` | use-case | `packages/application/src/leads/update-lead.use-case.ts:93` | etapa, dono, ganho/perda; avanço automático de funil |
| `uc:DeleteLeadUseCase` | use-case | `packages/application/src/leads/delete-lead.use-case.ts:15` | apaga também os arquivos do storage |
| `uc:CreateLeadProposalUseCase` | use-case | `packages/application/src/leads/create-lead-proposal.use-case.ts:51` | |
| `uc:ListLeadProposalsUseCase` | use-case | `packages/application/src/leads/list-lead-proposals.use-case.ts:17` | |
| `uc:ShareLeadProposalUseCase` | use-case | `packages/application/src/leads/share-lead-proposal.use-case.ts:23` | gera token |
| `uc:ViewSharedProposalUseCase` | use-case | `packages/application/src/leads/view-shared-proposal.use-case.ts:45` | `recordView` + notificação `proposal.viewed` |
| `uc:GetLeadQueueUseCase` | use-case | `packages/application/src/leads/lead-queue-settings.use-case.ts:26` | |
| `uc:UpdateLeadQueueSettingsUseCase` | use-case | `packages/application/src/leads/lead-queue-settings.use-case.ts:70` | |
| `uc:ListMyLeadOffersUseCase` | use-case | `packages/application/src/leads/list-my-lead-offers.use-case.ts:29` | |
| `uc:RespondLeadOfferUseCase` | use-case | `packages/application/src/leads/respond-lead-offer.use-case.ts:28` | no aceite: atribui o lead e grava o histórico |
| `uc:OfferLeadToQueueUseCase` | use-case | `packages/application/src/leads/offer-lead-to-queue.use-case.ts:38` | cria a oferta + notificação `lead.offered` |
| `uc:ProcessExpiredLeadOffersUseCase` | use-case | `packages/application/src/leads/process-expired-lead-offers.use-case.ts:25` | `passLeadToNextInQueue` :53 |
| `domain:resolveLeadScope` | domain-rule | `packages/application/src/leads/lead-scope.ts:26` | escopo próprio/equipe/org |
| `domain:applyLeadVisibility` | domain-rule | `packages/application/src/leads/lead-visibility.ts:11` | |
| `domain:notifyLeadDistributors` | domain-rule | `packages/application/src/leads/notify-lead-distributors.ts:16` | `lead.received` |
| `domain:duplicateLeadRecord` | domain-rule | `packages/application/src/leads/duplicate-lead-record.ts:24` | usado no duplicar e no avanço do Ganho |
| `port:ILeadRepository` | port | `packages/application/src/ports/lead.repository.ts:168` | `recordAssignmentChange` :193 |
| `port:ILeadProposalRepository` | port | `packages/application/src/ports/lead-proposal.repository.ts:61` | `findByShareToken`, `recordView` |
| `port:ILeadQueueRepository` | port | `packages/application/src/ports/lead-queue.repository.ts:53` | `createOffer`, `resolveOffer`, `claimExpiredOffers` |
| `repo:DrizzleLeadRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-lead.repository.ts:116` | |
| `repo:DrizzleLeadProposalRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-lead-proposal.repository.ts:35` | |
| `repo:DrizzleLeadQueueRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-lead-queue.repository.ts:43` | |
| `table:leads` | table | `packages/infrastructure/src/database/schema/leads.ts:18` | |
| `table:lead_comments` | table | `packages/infrastructure/src/database/schema/lead-comments.ts:11` | |
| `table:lead_assignment_history` | table | `packages/infrastructure/src/database/schema/lead-assignment-history.ts:11` | |
| `table:lead_proposals` | table | `packages/infrastructure/src/database/schema/lead-proposals.ts:21` | |
| `table:lead_queue_settings` | table | `packages/infrastructure/src/database/schema/lead-queue.ts:26` | |
| `table:lead_queue_members` | table | `packages/infrastructure/src/database/schema/lead-queue.ts:35` | |
| `table:lead_offers` | table | `packages/infrastructure/src/database/schema/lead-queue.ts:50` | |
| `perm:LEAD_READ` | permission | `packages/domain/src/auth/permission.ts:12` | `lead.read` |
| `perm:LEAD_CREATE` | permission | `packages/domain/src/auth/permission.ts:13` | |
| `perm:LEAD_UPDATE` | permission | `packages/domain/src/auth/permission.ts:14` | |
| `perm:LEAD_ASSIGN` | permission | `packages/domain/src/auth/permission.ts:15` | só checagem inline |
| `perm:LEAD_DELETE` | permission | `packages/domain/src/auth/permission.ts:16` | |
| `perm:LEAD_MANAGE_LOST` | permission | `packages/domain/src/auth/permission.ts:20` | ver/reabrir perdidos |
| `perm:LEAD_QUEUE_MANAGE` | permission | `packages/domain/src/auth/permission.ts:52` | |

## Arestas

- `web:KanbanPage` → `web:LeadModal` (renders)
- `web:KanbanPage` → `web:CreateLeadModal` (renders)
- `web:KanbanPage` → `web:useLeadsQuery` (uses)
- `web:KanbanPage` → `web:useUpdateLead` (uses)
- `web:LeadModal` → `web:useUpdateLead` (uses)
- `web:LeadModal` → `web:useDeleteLead` (uses)
- `web:LeadModal` → `web:useDuplicateLead` (uses)
- `web:LeadModal` → `web:useLeadHistoryQuery` (uses)
- `web:LeadModal` → `web:useCreateLeadComment` (uses)
- `web:LeadModal` → `web:useLeadProposalsQuery` (uses)
- `web:LeadModal` → `web:useCreateLeadProposal` (uses)
- `web:LeadModal` → `web:useShareLeadProposal` (uses)
- `web:CreateLeadModal` → `web:useCreateLead` (uses)
- `web:MobileLeadsPage` → `web:useLeadsQuery` (uses)
- `web:MobileNewLeadPage` → `web:useCreateLead` (uses)
- `web:MobileLeadPage` → `web:useMobileLead` (uses)
- `web:MobileLeadPage` → `web:MobileLeadEditSheet` (renders)
- `web:MobileLeadEditSheet` → `web:useUpdateLead` (uses)
- `web:useMobileLead` → `web:useLeadQuery` (uses)
- `web:useMobileLead` → `web:useLeadHistoryQuery` (uses)
- `web:useMobileLead` → `web:useLeadProposalsQuery` (uses)
- `web:useMobileLead` → `web:useUpdateLead` (uses)
- `web:useMobileLead` → `web:useCreateLeadComment` (uses)
- `web:useMobileLead` → `web:useShareLeadProposal` (uses)
- `web:MobileOfferPage` → `web:useMyLeadOffersQuery` (uses)
- `web:MobileOfferPage` → `web:useRespondLeadOffer` (uses)
- `web:LeadOfferPrompt` → `web:useMyLeadOffersQuery` (uses)
- `web:LeadOfferPrompt` → `web:useRespondLeadOffer` (uses)
- `web:FilaSection` → `web:useLeadQueueQuery` (uses)
- `web:FilaSection` → `web:useUpdateLeadQueue` (uses)
- `web:PublicProposalPage` → `web:usePublicProposalQuery` (uses)
- `web:useLeadsQuery` → `route:GET /leads` (http)
- `web:useLeadQuery` → `route:GET /leads/:id` (http)
- `web:useCreateLead` → `route:POST /leads` (http)
- `web:useUpdateLead` → `route:PATCH /leads/:id` (http)
- `web:useDeleteLead` → `route:DELETE /leads/:id` (http)
- `web:useDuplicateLead` → `route:POST /leads/:id/duplicate` (http)
- `web:useLeadHistoryQuery` → `route:GET /leads/:id/history` (http)
- `web:useCreateLeadComment` → `route:POST /leads/:id/comments` (http)
- `web:useLeadProposalsQuery` → `route:GET /leads/:id/proposals` (http)
- `web:useCreateLeadProposal` → `route:POST /leads/:id/proposals` (http)
- `web:useShareLeadProposal` → `route:POST /leads/:id/proposals/:proposalId/share` (http)
- `web:usePublicProposalQuery` → `route:GET /public/proposals/:token` (http)
- `web:useMyLeadOffersQuery` → `route:GET /lead-offers/mine` (http)
- `web:useRespondLeadOffer` → `route:POST /lead-offers/:id/:action` (http)
- `web:useLeadQueueQuery` → `route:GET /lead-queue` (http)
- `web:useUpdateLeadQueue` → `route:PUT /lead-queue` (http)
- `web:useLeadsQuery` → `web:leads-api` (calls)
- `web:useLeadQueueQuery` → `web:lead-queue-api` (calls)
- `route:GET /leads` → `uc:ListLeadsUseCase` (executes)
- `route:POST /leads` → `uc:CreateLeadUseCase` (executes)
- `route:GET /leads/:id` → `uc:GetLeadUseCase` (executes)
- `route:GET /leads/:id/history` → `uc:GetLeadHistoryUseCase` (executes)
- `route:POST /leads/:id/comments` → `uc:CreateLeadCommentUseCase` (executes)
- `route:POST /leads/:id/duplicate` → `uc:DuplicateLeadUseCase` (executes)
- `route:POST /leads/:id/proposals/:proposalId/share` → `uc:ShareLeadProposalUseCase` (executes)
- `route:GET /leads/:id/proposals` → `uc:ListLeadProposalsUseCase` (executes)
- `route:POST /leads/:id/proposals` → `uc:CreateLeadProposalUseCase` (executes)
- `route:PATCH /leads/:id` → `uc:UpdateLeadUseCase` (executes)
- `route:DELETE /leads/:id` → `uc:DeleteLeadUseCase` (executes)
- `route:GET /public/proposals/:token` → `uc:ViewSharedProposalUseCase` (executes)
- `route:GET /lead-queue` → `uc:GetLeadQueueUseCase` (executes)
- `route:PUT /lead-queue` → `uc:UpdateLeadQueueSettingsUseCase` (executes)
- `route:GET /lead-offers/mine` → `uc:ListMyLeadOffersUseCase` (executes)
- `route:POST /lead-offers/:id/:action` → `uc:RespondLeadOfferUseCase` (executes)
- `route:POST /lead-offers/push-response` → `uc:RespondLeadOfferUseCase` (executes)
- `route:GET /leads` → `perm:LEAD_READ` (requires)
- `route:GET /leads` → `perm:LEAD_MANAGE_LOST` (requires)
- `route:POST /leads` → `perm:LEAD_CREATE` (requires)
- `route:POST /leads/:id/duplicate` → `perm:LEAD_CREATE` (requires)
- `route:PATCH /leads/:id` → `perm:LEAD_UPDATE` (requires)
- `route:PATCH /leads/:id` → `perm:LEAD_ASSIGN` (requires)
- `route:PATCH /leads/:id` → `perm:LEAD_MANAGE_LOST` (requires)
- `route:DELETE /leads/:id` → `perm:LEAD_DELETE` (requires)
- `route:GET /lead-queue` → `perm:LEAD_QUEUE_MANAGE` (requires)
- `route:PUT /lead-queue` → `perm:LEAD_QUEUE_MANAGE` (requires)
- `uc:ListLeadsUseCase` → `domain:resolveLeadScope` (uses)
- `uc:ListLeadsUseCase` → `domain:applyLeadVisibility` (uses)
- `uc:ListLeadsUseCase` → `port:ILeadRepository` (depends)
- `uc:CreateLeadUseCase` → `port:ILeadRepository` (depends)
- `uc:GetLeadUseCase` → `port:ILeadRepository` (depends)
- `uc:UpdateLeadUseCase` → `port:ILeadRepository` (depends)
- `uc:DeleteLeadUseCase` → `port:ILeadRepository` (depends)
- `uc:DuplicateLeadUseCase` → `port:ILeadRepository` (depends)
- `uc:DuplicateLeadUseCase` → `domain:duplicateLeadRecord` (uses)
- `uc:UpdateLeadUseCase` → `domain:duplicateLeadRecord` (uses)
- `uc:CreateLeadCommentUseCase` → `port:ILeadRepository` (depends)
- `uc:CreateLeadProposalUseCase` → `port:ILeadProposalRepository` (depends)
- `uc:ListLeadProposalsUseCase` → `port:ILeadProposalRepository` (depends)
- `uc:ShareLeadProposalUseCase` → `port:ILeadProposalRepository` (depends)
- `uc:ViewSharedProposalUseCase` → `port:ILeadProposalRepository` (depends)
- `uc:GetLeadQueueUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:UpdateLeadQueueSettingsUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:ListMyLeadOffersUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:RespondLeadOfferUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:RespondLeadOfferUseCase` → `port:ILeadRepository` (depends)
- `uc:RespondLeadOfferUseCase` → `uc:OfferLeadToQueueUseCase` (calls)
- `uc:OfferLeadToQueueUseCase` → `port:ILeadQueueRepository` (depends)
- `uc:ProcessExpiredLeadOffersUseCase` → `uc:OfferLeadToQueueUseCase` (calls)
- `uc:ProcessExpiredLeadOffersUseCase` → `domain:notifyLeadDistributors` (calls)
- `repo:DrizzleLeadRepository` → `port:ILeadRepository` (implements)
- `repo:DrizzleLeadProposalRepository` → `port:ILeadProposalRepository` (implements)
- `repo:DrizzleLeadQueueRepository` → `port:ILeadQueueRepository` (implements)
- `repo:DrizzleLeadRepository` → `table:leads` (writes)
- `repo:DrizzleLeadRepository` → `table:lead_comments` (writes)
- `repo:DrizzleLeadRepository` → `table:lead_assignment_history` (writes)
- `repo:DrizzleLeadProposalRepository` → `table:lead_proposals` (writes)
- `repo:DrizzleLeadQueueRepository` → `table:lead_queue_settings` (writes)
- `repo:DrizzleLeadQueueRepository` → `table:lead_queue_members` (writes)
- `repo:DrizzleLeadQueueRepository` → `table:lead_offers` (writes)

## Permissões

- Os papéis estão em [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md):
  - SELLER tem LEAD READ/CREATE/UPDATE;
  - BACKOFFICE tem READ/CREATE/UPDATE/ASSIGN;
  - MANAGER tem todas as de lead + LEAD_QUEUE_MANAGE;
  - ADMIN tem todas, exceto NETWORK_READ.
- `requirePermission` em `leads.route.ts`, conforme a tabela de nós.
- Checagens inline em `leads.route.ts`:
  - LEAD_MANAGE_LOST em `leads.route.ts:404` e `leads.route.ts:1001`;
  - LEAD_ASSIGN em `leads.route.ts:415`, `leads.route.ts:459` e `leads.route.ts:988`.
- Escopo de dados: `resolveLeadScope` / `applyLeadVisibility`.
- Regra de funil: vendedor não altera leads do ADM (`assertCanChangeLeadsInFunnel`, ver [funis-kanban.md](funis-kanban.md)).
- A UI também esconde ações (`LeadModal.tsx:1041-1047`, `KanbanPage.tsx:623-626`, `CreateLeadModal.tsx:50`). Isso é só UI: a checagem que vale é a do servidor.

## Eventos / notificações / workers

- **Notificações**:
  - `lead.offered`: `offer-lead-to-queue.use-case.ts:75`;
  - `lead.received`: `notify-lead-distributors.ts:25` e `create-webhook-lead.use-case.ts:92`;
  - `proposal.viewed`: `view-shared-proposal.use-case.ts:80`, com cooldown de 30 min (:23).
  - CRUD, Ganho e reatribuição **não** notificam.
- **Push**: `lead.offered` vai com botões Aceitar/Recusar, que respondem em `POST /lead-offers/push-response`. Ver [notificacoes-push.md](notificacoes-push.md).
- **Activity log**:
  - `lead.created`, `lead.comment_added`, `lead.duplicated`;
  - `lead.stage_changed` / `assigned` / `won` / `lost` / `reopened` / `updated` (`update-lead.use-case.ts:299-330`);
  - `lead.deleted`, `lead.proposal_created`.
- **Histórico de atribuição** (`lead_assignment_history`): gravado por UpdateLead e pelo aceite da oferta.
- **Worker** `lead-offer-expiry` (a cada 15 s) → `ProcessExpiredLeadOffersUseCase`. Ver [workers.md](workers.md).
- **Ganho**: avança o lead de funil (ver [funis-kanban.md](funis-kanban.md)). Confetti no web (`LeadModal.tsx:1091`) e no PWA (`MobileLeadPage.tsx:677`).

## Para mudar X, toque em…

- **Novo campo no lead**, na ordem:
  1. `schema/leads.ts`;
  2. `ports/lead.repository.ts`;
  3. `drizzle-lead.repository.ts`;
  4. use cases create/update-lead;
  5. zod em `leads.route.ts` (POST :429, PATCH :953);
  6. tipos em `lib/leads-api.ts`;
  7. telas: `CreateLeadModal` / `LeadModal` / `MobileNewLeadPage` / `MobileLeadEditSheet` (+ `lib/mobile-lead-edit.ts`).
- **Quem vê quais leads** → `lead-scope.ts`, `lead-visibility.ts` e os filtros inline em `leads.route.ts:404-415`.
- **Fila de distribuição**:
  - timeout: `LEAD_QUEUE_TIMEOUT_LIMITS` em `lead-queue-settings.use-case.ts:10`, espelhado em `lib/lead-queue-api.ts`;
  - oferta: `offer-lead-to-queue.use-case.ts`;
  - expiração: `workers/lead-offer-expiry.ts`;
  - UI: `FilaSection`, `LeadOfferPrompt`, `MobileOfferPage`.
- **Link público da proposta** → `share-lead-proposal.use-case.ts`, `view-shared-proposal.use-case.ts`, `public-proposals.route.ts`, `PublicProposalPage.tsx` e `lib/proposal-share.ts`.
- **Histórico do lead** (texto dos eventos) → `get-lead-history.use-case.ts` + `apps/web/src/lib/activity-format.ts`.
