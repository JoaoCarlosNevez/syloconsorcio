# Integrações: webhook de leads, API keys e e-mail da ficha

Este domínio cobre três integrações:
- **Webhook de entrada de leads**: autenticado por API key da organização.
- **Gestão das API keys**: Configurações → Integrações.
- **Envio da ficha de adesão pelo próprio CRM** (Resend): sai de um endereço da plataforma com o nome de quem enviou, e não precisa de login no Google.

```mermaid
flowchart LR
  EXT[sistema externo] -->|x-api-key| WH[POST /webhooks/leads] --> CWL[CreateWebhookLeadUseCase]
  CWL --> CL[CreateLeadUseCase] --> L[(leads)]
  CWL -->|lead.received| N[(notifications)]
  CWL --> OQ[OfferLeadToQueueUseCase]
  WH --> AK[IApiKeyRepository] --> K[(organization_api_keys)]
  IS[IntegracoesSection] --> UAK[useApiKeys] -->|/organization/api-keys| AKR[api-keys.route.ts] --> AK
  AT[AdhesionTab] --> UAE[useAdhesionEmail] --> AEA[adhesion-email-api]
  AEA -->|GET /integrations/email · POST /leads/:id/adhesion/email| AER[adhesion-email.route.ts] --> SAE[SendAdhesionEmailUseCase]
  SAE --> IMS[IMailSender] -.-> RMS[ResendMailSender] --> RS[(API do Resend)]
  SAE --> DOC[(documentos da adesão no Storage)]
  AT -.sem RESEND_API_KEY.-> MT[mailto: programa de e-mail do usuário]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:IntegracoesSection` | component | `apps/web/src/pages/config/IntegracoesSection.tsx:580` | `canManage` = `integration.manage`; doc do webhook |
| `web:useApiKeys` | hook | `apps/web/src/hooks/useApiKeys.ts:11` | query :11, create :19, revoke :30 |
| `web:api-keys-api` | api-client | `apps/web/src/lib/api-keys-api.ts:22` | |
| `web:adhesion-email` | lib | `apps/web/src/lib/adhesion-email.ts:19` | conteúdo + fallback `mailto` |
| `route:GET /organization/api-keys` | route | `apps/api/src/routes/api-keys.route.ts:63` | INTEGRATION_MANAGE |
| `route:POST /organization/api-keys` | route | `apps/api/src/routes/api-keys.route.ts:72` | INTEGRATION_MANAGE |
| `route:DELETE /organization/api-keys/:id` | route | `apps/api/src/routes/api-keys.route.ts:108` | INTEGRATION_MANAGE |
| `lib:api-keys` | lib | `apps/api/src/lib/api-keys.ts:22` | `hashApiKey`, `generateApiKey` :26, `extractApiKey` :32 |
| `route:POST /webhooks/leads` | route | `apps/api/src/routes/webhooks.route.ts:139` | API key; rate limit por chave e por IP; 409 se o telefone já existe |
| `uc:CreateWebhookLeadUseCase` | use-case | `packages/application/src/leads/create-webhook-lead.use-case.ts:51` | dedup por telefone → CreateLead → notifica → fila |
| `port:IApiKeyRepository` | port | `packages/application/src/ports/api-key.repository.ts:29` | |
| `repo:DrizzleApiKeyRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-api-key.repository.ts:50` | `findActiveByHash` :107, `markUsed` :123 |
| `table:organization_api_keys` | table | `packages/infrastructure/src/database/schema/organization-api-keys.ts:15` | |
| `web:useAdhesionEmail` | hook | `apps/web/src/hooks/useAdhesionEmail.ts:10` | `useAdhesionEmailStatus` :10, `useSendAdhesionEmail` :18 |
| `web:adhesion-email-api` | api-client | `apps/web/src/lib/adhesion-email-api.ts:28` | `getAdhesionEmailStatus` :28, `sendAdhesionEmail` :32 |
| `route:GET /integrations/email` | route | `apps/api/src/routes/adhesion-email.route.ts:54` | `{ available, from }`; só auth |
| `route:POST /leads/:id/adhesion/email` | route | `apps/api/src/routes/adhesion-email.route.ts:60` | LEAD_READ + escopo do lead; 503 `EMAIL_UNAVAILABLE` sem Resend |
| `uc:SendAdhesionEmailUseCase` | use-case | `packages/application/src/leads/send-adhesion-email.use-case.ts:55` | `senderDisplayName` :50; anexos até ~28 MB (:25) |
| `port:IMailSender` | port | `packages/application/src/ports/mail.ports.ts:25` | `OutgoingMail` :12 |
| `adapter:ResendMailSender` | adapter | `packages/infrastructure/src/mail/resend-mail.sender.ts:39` | `fetch` na API do Resend, sem SDK; `buildResendPayload` :19 |
| `table:user_google_accounts` | table | `packages/infrastructure/src/database/schema/user-google-accounts.ts:17` | **sem uso** desde a13b69c; o schema fica só para o drizzle-kit não gerar DROP |
| `perm:INTEGRATION_MANAGE` | permission | `packages/domain/src/auth/permission.ts:49` | só o Dono |

## Arestas

- `web:ConfigPage` → `web:IntegracoesSection` (renders)
- `web:IntegracoesSection` → `web:useApiKeys` (uses)
- `web:useApiKeys` → `web:api-keys-api` (calls)
- `web:useApiKeys` → `route:GET /organization/api-keys` (http)
- `web:useApiKeys` → `route:POST /organization/api-keys` (http)
- `web:useApiKeys` → `route:DELETE /organization/api-keys/:id` (http)
- `web:AdhesionTab` → `web:adhesion-email` (uses)
- `web:AdhesionTab` → `web:useAdhesionEmail` (uses)
- `web:useAdhesionEmail` → `web:adhesion-email-api` (calls)
- `web:useAdhesionEmail` → `route:GET /integrations/email` (http)
- `web:useAdhesionEmail` → `route:POST /leads/:id/adhesion/email` (http)
- `route:GET /organization/api-keys` → `perm:INTEGRATION_MANAGE` (requires)
- `route:POST /organization/api-keys` → `perm:INTEGRATION_MANAGE` (requires)
- `route:DELETE /organization/api-keys/:id` → `perm:INTEGRATION_MANAGE` (requires)
- `route:POST /organization/api-keys` → `lib:api-keys` (uses)
- `route:GET /organization/api-keys` → `port:IApiKeyRepository` (calls)
- `route:POST /organization/api-keys` → `port:IApiKeyRepository` (calls)
- `route:DELETE /organization/api-keys/:id` → `port:IApiKeyRepository` (calls)
- `route:POST /webhooks/leads` → `lib:api-keys` (uses)
- `route:POST /webhooks/leads` → `port:IApiKeyRepository` (calls)
- `route:POST /webhooks/leads` → `uc:CreateWebhookLeadUseCase` (executes)
- `uc:CreateWebhookLeadUseCase` → `uc:CreateLeadUseCase` (calls)
- `uc:CreateWebhookLeadUseCase` → `uc:OfferLeadToQueueUseCase` (calls)
- `uc:CreateWebhookLeadUseCase` → `domain:notifyLeadDistributors` (calls)
- `uc:CreateWebhookLeadUseCase` → `port:INotificationRepository` (emits)
- `repo:DrizzleApiKeyRepository` → `port:IApiKeyRepository` (implements)
- `repo:DrizzleApiKeyRepository` → `table:organization_api_keys` (writes)
- `route:POST /leads/:id/adhesion/email` → `perm:LEAD_READ` (requires)
- `route:POST /leads/:id/adhesion/email` → `uc:SendAdhesionEmailUseCase` (executes)
- `route:GET /integrations/email` → `uc:SendAdhesionEmailUseCase` (reads)
- `uc:SendAdhesionEmailUseCase` → `port:IMailSender` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:IUserRepository` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:ILeadRepository` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:IOrganizationRepository` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:IAdministratorRepository` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:ILeadAdhesionRepository` (depends)
- `uc:SendAdhesionEmailUseCase` → `port:IStorageProvider` (depends)
- `uc:SendAdhesionEmailUseCase` → `domain:resolveLeadScope` (uses)
- `uc:SendAdhesionEmailUseCase` → `port:IActivityLogRepository` (writes)
- `adapter:ResendMailSender` → `port:IMailSender` (implements)
- `lib:main.ts` → `adapter:ResendMailSender` (registers)
- `lib:app.ts` → `uc:SendAdhesionEmailUseCase` (registers)

## Permissões

- **API keys**: `INTEGRATION_MANAGE`, que só o Dono tem.
- **Webhook**: não há usuário. A organização é definida pela API key, buscada pelo hash, e o rate limit protege as chamadas por IP sem chave.
- **`GET /integrations/email`**: só auth, sem tenant.
- **E-mail da ficha** (`POST /leads/:id/adhesion/email`): exige auth + tenant + `LEAD_READ`, mais o escopo do lead.

## Eventos

- **Activity log**:
  - `organization.api_key_created` e `organization.api_key_revoked`;
  - `lead.adhesion_emailed`;
  - `lead.created`, no webhook, via CreateLead.
- **Webhook**:
  - gera a notificação `lead.received`;
  - oferece o lead à fila ou avisa os distribuidores (ver [leads.md](leads.md));
  - registra o uso da chave com `markUsed`.
- **Envio da ficha** (`SendAdhesionEmailUseCase`):
  - remetente `<nome> via SyloCRM <MAIL_FROM_ADDRESS>`; reply-to e cópia para o e-mail de quem enviou;
  - destinatários só da administradora cadastrada na organização (nunca vêm do cliente);
  - anexa os documentos da adesão do Storage; acima de ~28 MB responde 400 com a frase para o usuário.
- **Env** (`apps/api/src/config/env.ts:55`, montado em `apps/api/src/main.ts:115`):
  - `RESEND_API_KEY`: sem ela, `GET /integrations/email` dá `available: false`, o POST responde 503 `EMAIL_UNAVAILABLE` e o front abre o `mailto:`;
  - `MAIL_FROM_ADDRESS`: padrão `fichas@sylocrm.com.br`; precisa ser de domínio verificado no Resend.

## Para mudar X, toque em…

- **Campo novo no webhook**:
  - zod em `webhooks.route.ts`;
  - `CreateWebhookLeadInput` em `create-webhook-lead.use-case.ts`;
  - documentação na `IntegracoesSection`.
- **Formato/limites da API key**:
  - `apps/api/src/lib/api-keys.ts`;
  - `WEBHOOK_RATE_LIMIT` em `webhooks.route.ts`;
  - `schema/organization-api-keys.ts`.
- **Conteúdo/anexos/destinatários do e-mail da ficha**:
  - servidor: `send-adhesion-email.use-case.ts` (`execute`, `attachmentsFor`, `MAIL_MAX_ATTACHMENTS_BYTES`);
  - front: `lib/adhesion-email.ts` (texto e `mailto`) e `AdhesionTab.tsx` (`handleSendEmail`, `sendThroughCrm`).
- **Provedor de e-mail / remetente**:
  - `packages/infrastructure/src/mail/resend-mail.sender.ts` (`buildResendPayload`);
  - `RESEND_API_KEY` / `MAIL_FROM_ADDRESS` em `apps/api/src/config/env.ts` e nos stacks `deploy/api-stack.yml`, `deploy/api-dev-stack.yml`;
  - trocar de provedor = nova implementação de `IMailSender` e trocar a montagem em `apps/api/src/main.ts`.
- **Tabela `user_google_accounts`**: está sem uso; apagá-la exige migração com DROP e remover `schema/user-google-accounts.ts`.
