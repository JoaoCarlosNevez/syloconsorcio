# Ficha de adesão

Este domínio cobre a ficha de adesão do lead: dados do cliente, cotas (inclusive o % de comissão por cota), documentos anexados e a sincronização disso com as comissões.

- No web, a ficha é a aba **Adesão** do `LeadModal`.
- No PWA, fica em `/m/leads/:id/adesao`.
- O envio da ficha por e-mail (pelo CRM, via Resend) está documentado em [integracoes-webhooks-email.md](integracoes-webhooks-email.md); as comissões, em [comissoes.md](comissoes.md).

```mermaid
flowchart LR
  LM[LeadModal] --> AT[AdhesionTab] --> AD[AdhesionDocuments]
  MAP[MobileAdhesionPage] --> UMA[useMobileAdhesion]
  AT & UMA --> H[useLeadAdhesionQuery / useSaveLeadAdhesion / useAdhesionDocuments*] --> LA[leads-api]
  AT & UMA --> AC[adhesion-checklist lib]
  LA -->|GET/PUT /leads/:id/adhesion| LR[leads.route.ts]
  LA -->|/leads/:id/adhesion/documents| LR
  LR --> UC[lead-adhesion.use-cases] --> P[ILeadAdhesionRepository] --> R[DrizzleLeadAdhesionRepository] --> T[(lead_adhesions / lead_adhesion_quotas / lead_adhesion_documents)]
  UC --> ST[IStorageProvider → SupabaseStorageAdapter]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:AdhesionTab` | component | `apps/web/src/pages/kanban/AdhesionTab.tsx:156` | ficha no web |
| `web:AdhesionDocuments` | component | `apps/web/src/pages/kanban/AdhesionDocuments.tsx:64` | upload/remoção de documentos |
| `web:LeadAttachments` | component | `apps/web/src/pages/kanban/LeadAttachments.tsx:41` | anexos no LeadModal |
| `web:MobileAdhesionPage` | page | `apps/web/src/pages/mobile/MobileAdhesionPage.tsx:133` | `/m/leads/:id/adesao` |
| `web:MobileQuotaCredits` | component | `apps/web/src/pages/mobile/MobileQuotaCredits.tsx:8` | crédito por cota (novo lead / edição) |
| `web:useMobileAdhesion` | hook | `apps/web/src/hooks/useMobileAdhesion.ts:35` | agrega os hooks da ficha; estimativa de comissão |
| `web:useLeadAdhesionQuery` | hook | `apps/web/src/hooks/useLeads.ts:160` | → `getLeadAdhesion` |
| `web:useAdhesionDocumentsQuery` | hook | `apps/web/src/hooks/useLeads.ts:172` | → `listAdhesionDocuments` |
| `web:useUploadAdhesionDocument` | hook | `apps/web/src/hooks/useLeads.ts:183` | → `uploadAdhesionDocument` |
| `web:useDeleteAdhesionDocument` | hook | `apps/web/src/hooks/useLeads.ts:196` | → `deleteAdhesionDocument` |
| `web:useSaveLeadAdhesion` | hook | `apps/web/src/hooks/useLeads.ts:209` | → `saveLeadAdhesion`; invalida `['commissions']` |
| `web:adhesion-checklist` | lib | `apps/web/src/lib/adhesion-checklist.ts:219` | `adhesionProgress`, `buildAdhesionForm` :354, `adhesionFields` :415, `parsePercent` :283 |
| `route:GET /leads/:id/adhesion` | route | `apps/api/src/routes/leads.route.ts:606` | LEAD_READ |
| `route:PUT /leads/:id/adhesion` | route | `apps/api/src/routes/leads.route.ts:628` | LEAD_UPDATE |
| `route:GET /leads/:id/adhesion/documents` | route | `apps/api/src/routes/leads.route.ts:778` | LEAD_READ |
| `route:POST /leads/:id/adhesion/documents` | route | `apps/api/src/routes/leads.route.ts:801` | LEAD_UPDATE; multipart |
| `route:DELETE /leads/:id/adhesion/documents/:documentId` | route | `apps/api/src/routes/leads.route.ts:853` | LEAD_UPDATE |
| `uc:GetLeadAdhesionUseCase` | use-case | `packages/application/src/leads/lead-adhesion.use-cases.ts:78` | |
| `uc:SaveLeadAdhesionUseCase` | use-case | `packages/application/src/leads/lead-adhesion.use-cases.ts:110` | valida cotas e vendedor; upsert |
| `uc:UploadAdhesionDocumentUseCase` | use-case | `packages/application/src/leads/lead-adhesion.use-cases.ts:235` | limite de tamanho/tipo |
| `uc:ListAdhesionDocumentsUseCase` | use-case | `packages/application/src/leads/lead-adhesion.use-cases.ts:325` | URL assinada |
| `uc:DeleteAdhesionDocumentUseCase` | use-case | `packages/application/src/leads/lead-adhesion.use-cases.ts:363` | |
| `domain:copyLeadAdhesion` | domain-rule | `packages/application/src/leads/copy-lead-adhesion.ts:11` | copia a ficha no avanço do Ganho |
| `port:ILeadAdhesionRepository` | port | `packages/application/src/ports/lead-adhesion.repository.ts:79` | |
| `port:IStorageProvider` | port | `packages/application/src/ports/storage.provider.ts:29` | também usado por avatar e ícone da org |
| `repo:DrizzleLeadAdhesionRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-lead-adhesion.repository.ts:82` | |
| `adapter:SupabaseStorageAdapter` | adapter | `packages/infrastructure/src/storage/supabase-storage.adapter.ts:15` | |
| `table:lead_adhesions` | table | `packages/infrastructure/src/database/schema/lead-adhesions.ts:26` | |
| `table:lead_adhesion_documents` | table | `packages/infrastructure/src/database/schema/lead-adhesions.ts:75` | |
| `table:lead_adhesion_quotas` | table | `packages/infrastructure/src/database/schema/lead-adhesions.ts:110` | `installment_due_day` (pós-venda), % de comissão |

## Arestas

- `web:LeadModal` → `web:AdhesionTab` (renders)
- `web:LeadModal` → `web:LeadAttachments` (renders)
- `web:AdhesionTab` → `web:AdhesionDocuments` (renders)
- `web:AdhesionTab` → `web:useLeadAdhesionQuery` (uses)
- `web:AdhesionTab` → `web:useSaveLeadAdhesion` (uses)
- `web:AdhesionTab` → `web:useUpdateLead` (uses)
- `web:AdhesionTab` → `web:adhesion-checklist` (uses)
- `web:AdhesionDocuments` → `web:useAdhesionDocumentsQuery` (uses)
- `web:AdhesionDocuments` → `web:useUploadAdhesionDocument` (uses)
- `web:AdhesionDocuments` → `web:useDeleteAdhesionDocument` (uses)
- `web:LeadAttachments` → `web:useAdhesionDocumentsQuery` (uses)
- `web:MobileAdhesionPage` → `web:useMobileAdhesion` (uses)
- `web:MobileNewLeadPage` → `web:MobileQuotaCredits` (renders)
- `web:MobileLeadEditSheet` → `web:MobileQuotaCredits` (renders)
- `web:useMobileAdhesion` → `web:useLeadAdhesionQuery` (uses)
- `web:useMobileAdhesion` → `web:useAdhesionDocumentsQuery` (uses)
- `web:useMobileAdhesion` → `web:useUploadAdhesionDocument` (uses)
- `web:useMobileAdhesion` → `web:useDeleteAdhesionDocument` (uses)
- `web:useMobileAdhesion` → `web:adhesion-checklist` (uses)
- `web:useLeadAdhesionQuery` → `route:GET /leads/:id/adhesion` (http)
- `web:useSaveLeadAdhesion` → `route:PUT /leads/:id/adhesion` (http)
- `web:useAdhesionDocumentsQuery` → `route:GET /leads/:id/adhesion/documents` (http)
- `web:useUploadAdhesionDocument` → `route:POST /leads/:id/adhesion/documents` (http)
- `web:useDeleteAdhesionDocument` → `route:DELETE /leads/:id/adhesion/documents/:documentId` (http)
- `route:GET /leads/:id/adhesion` → `uc:GetLeadAdhesionUseCase` (executes)
- `route:PUT /leads/:id/adhesion` → `uc:SaveLeadAdhesionUseCase` (executes)
- `route:GET /leads/:id/adhesion/documents` → `uc:ListAdhesionDocumentsUseCase` (executes)
- `route:POST /leads/:id/adhesion/documents` → `uc:UploadAdhesionDocumentUseCase` (executes)
- `route:DELETE /leads/:id/adhesion/documents/:documentId` → `uc:DeleteAdhesionDocumentUseCase` (executes)
- `route:GET /leads/:id/adhesion` → `perm:LEAD_READ` (requires)
- `route:PUT /leads/:id/adhesion` → `perm:LEAD_UPDATE` (requires)
- `uc:GetLeadAdhesionUseCase` → `port:ILeadAdhesionRepository` (depends)
- `uc:SaveLeadAdhesionUseCase` → `port:ILeadAdhesionRepository` (depends)
- `uc:UploadAdhesionDocumentUseCase` → `port:ILeadAdhesionRepository` (depends)
- `uc:UploadAdhesionDocumentUseCase` → `port:IStorageProvider` (depends)
- `uc:ListAdhesionDocumentsUseCase` → `port:IStorageProvider` (depends)
- `uc:DeleteAdhesionDocumentUseCase` → `port:IStorageProvider` (depends)
- `uc:UpdateLeadUseCase` → `domain:copyLeadAdhesion` (calls)
- `uc:UpdateLeadUseCase` → `port:ILeadAdhesionRepository` (depends)
- `repo:DrizzleLeadAdhesionRepository` → `port:ILeadAdhesionRepository` (implements)
- `adapter:SupabaseStorageAdapter` → `port:IStorageProvider` (implements)
- `repo:DrizzleLeadAdhesionRepository` → `table:lead_adhesions` (writes)
- `repo:DrizzleLeadAdhesionRepository` → `table:lead_adhesion_quotas` (writes)
- `repo:DrizzleLeadAdhesionRepository` → `table:lead_adhesion_documents` (writes)

## Permissões

- Ler a ficha e os documentos exige `LEAD_READ`; salvar, enviar documento e remover documento exigem `LEAD_UPDATE`.
- O escopo do lead é verificado pelo `resolveLeadScope`.
- O % de comissão de cota já confirmada só pode ser alterado por quem tem `commission.manage`:
  - na UI, por `isCommissionLocked`;
  - no servidor, pela sincronização das comissões (ver [comissoes.md](comissoes.md)).

## Eventos

- **Activity log**: `lead.adhesion_updated`, `lead.document_uploaded` e `lead.document_deleted`.
- **Ganho**: ao avançar de funil, `copyLeadAdhesion` copia a ficha para o novo card.
- **Pós-venda**: `installment_due_day` da cota 1 alimenta as tarefas mensais de cobrança (ver [pos-venda.md](pos-venda.md)).

## Para mudar X, toque em…

- **Novo campo da ficha ou da cota**, nesta ordem:
  1. `schema/lead-adhesions.ts`
  2. `ports/lead-adhesion.repository.ts`
  3. `drizzle-lead-adhesion.repository.ts`
  4. `lead-adhesion.use-cases.ts` (validação)
  5. zod do `PUT /leads/:id/adhesion`
  6. `lib/leads-api.ts` (tipos)
  7. `lib/adhesion-checklist.ts` (`buildAdhesionForm` / `adhesionFields`)
  8. `AdhesionTab.tsx` e `MobileAdhesionPage.tsx`
- **Tipos/tamanho de documento aceitos** → constantes no topo de `UploadAdhesionDocumentUseCase` (`lead-adhesion.use-cases.ts`) e `ADHESION_DOCUMENTS` em `lib/adhesion-checklist.ts`.
- **Progresso do checklist da ficha** → `adhesionProgress` em `lib/adhesion-checklist.ts`.
- **O que é copiado no Ganho** → `copy-lead-adhesion.ts`.
