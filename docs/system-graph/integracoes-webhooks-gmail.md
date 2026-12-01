# Integrações: webhook de leads, API keys e Gmail

Este domínio cobre três integrações:
- **Webhook de entrada de leads**: autenticado por API key da organização.
- **Gestão das API keys**: Configurações → Integrações.
- **Envio da ficha de adesão pelo Gmail do usuário**: OAuth com escopo `gmail.send`.

```mermaid
flowchart LR
  EXT[sistema externo] -->|x-api-key| WH[POST /webhooks/leads] --> CWL[CreateWebhookLeadUseCase]
  CWL --> CL[CreateLeadUseCase] --> L[(leads)]
  CWL -->|lead.received| N[(notifications)]
  CWL --> OQ[OfferLeadToQueueUseCase]
  WH --> AK[IApiKeyRepository] --> K[(organization_api_keys)]
  IS[IntegracoesSection] --> UAK[useApiKeys] -->|/organization/api-keys| AKR[api-keys.route.ts] --> AK
  GS[GmailSection] --> UGM[useGoogleMail] -->|/integrations/google*| GR[google-mail.route.ts] --> GU[GmailUseCases]
  AT[AdhesionTab] -->|POST /leads/:id/adhesion/email| GR
  GU --> GW[GoogleGmailGateway] --> G[(Google OAuth / Gmail API)]
  GU --> GA[DrizzleGoogleAccountRepository + TokenCipher] --> UGA[(user_google_accounts)]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:IntegracoesSection` | component | `apps/web/src/pages/config/IntegracoesSection.tsx:580` | `canManage` = `integration.manage`; doc do webhook |
| `web:useApiKeys` | hook | `apps/web/src/hooks/useApiKeys.ts:11` | query :11, create :19, revoke :30 |
| `web:api-keys-api` | api-client | `apps/web/src/lib/api-keys-api.ts:22` | |
| `web:GmailSection` | component | `apps/web/src/pages/config/GmailSection.tsx:16` | |
| `web:useGoogleMail` | hook | `apps/web/src/hooks/useGoogleMail.ts:16` | status, connect :21, disconnect :30, `useSendAdhesionEmail` :38 |
| `web:google-mail-api` | api-client | `apps/web/src/lib/google-mail-api.ts:28` | |
| `web:adhesion-email` | lib | `apps/web/src/lib/adhesion-email.ts:19` | conteúdo + fallback `mailto` |
| `route:GET /organization/api-keys` | route | `apps/api/src/routes/api-keys.route.ts:63` | INTEGRATION_MANAGE |
| `route:POST /organization/api-keys` | route | `apps/api/src/routes/api-keys.route.ts:72` | INTEGRATION_MANAGE |
| `route:DELETE /organization/api-keys/:id` | route | `apps/api/src/routes/api-keys.route.ts:108` | INTEGRATION_MANAGE |
| `lib:api-keys` | lib | `apps/api/src/lib/api-keys.ts:22` | `hashApiKey`, `generateApiKey` :26, `extractApiKey` :32 |
| `route:POST /webhooks/leads` | route | `apps/api/src/routes/webhooks.route.ts:139` | API key; rate limit por chave e por IP; 409 se o telefone já existe |
| `uc:CreateWebhookLeadUseCase` | use-case | `packages/application/src/leads/create-webhook-lead.use-case.ts:51` | dedup por telefone → CreateLead → notifica → fila |
| `route:GET /integrations/google` | route | `apps/api/src/routes/google-mail.route.ts:93` | status |
| `route:POST /integrations/google/connect` | route | `apps/api/src/routes/google-mail.route.ts:103` | URL de autorização |
| `route:GET /integrations/google/callback` | route | `apps/api/src/routes/google-mail.route.ts:118` | público; `state` assinado |
| `route:DELETE /integrations/google` | route | `apps/api/src/routes/google-mail.route.ts:151` | revoga o token no Google |
| `route:POST /leads/:id/adhesion/email` | route | `apps/api/src/routes/google-mail.route.ts:161` | LEAD_READ + escopo do lead |
| `uc:GmailUseCases` | use-case | `packages/application/src/google/gmail.use-cases.ts:51` | `sendAdhesion` :107 |
| `port:IApiKeyRepository` | port | `packages/application/src/ports/api-key.repository.ts:29` | |
| `port:IGoogleAccountRepository` | port | `packages/application/src/ports/gmail.ports.ts:13` | |
| `port:IGmailGateway` | port | `packages/application/src/ports/gmail.ports.ts:49` | |
| `port:IOAuthStateSigner` | port | `packages/application/src/ports/gmail.ports.ts:70` | |
| `repo:DrizzleApiKeyRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-api-key.repository.ts:50` | `findActiveByHash` :107, `markUsed` :123 |
| `repo:DrizzleGoogleAccountRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-google-account.repository.ts:11` | token cifrado |
| `adapter:GoogleGmailGateway` | adapter | `packages/infrastructure/src/google/google-gmail.gateway.ts:96` | escopo `gmail.send` |
| `adapter:HmacOAuthStateSigner` | adapter | `packages/infrastructure/src/google/oauth-state.signer.ts:14` | |
| `adapter:TokenCipher` | adapter | `packages/infrastructure/src/google/token-cipher.ts:9` | chave `TOKEN_ENCRYPTION_KEY` |
| `table:organization_api_keys` | table | `packages/infrastructure/src/database/schema/organization-api-keys.ts:15` | |
| `table:user_google_accounts` | table | `packages/infrastructure/src/database/schema/user-google-accounts.ts:13` | |
| `perm:INTEGRATION_MANAGE` | permission | `packages/domain/src/auth/permission.ts:49` | só o Dono |

## Arestas

- `web:ConfigPage` → `web:IntegracoesSection` (renders)
- `web:ConfigPage` → `web:GmailSection` (renders)
- `web:IntegracoesSection` → `web:useApiKeys` (uses)
- `web:useApiKeys` → `web:api-keys-api` (calls)
- `web:useApiKeys` → `route:GET /organization/api-keys` (http)
- `web:useApiKeys` → `route:POST /organization/api-keys` (http)
- `web:useApiKeys` → `route:DELETE /organization/api-keys/:id` (http)
- `web:GmailSection` → `web:useGoogleMail` (uses)
- `web:AdhesionTab` → `web:useGoogleMail` (uses)
- `web:AdhesionTab` → `web:adhesion-email` (uses)
- `web:useGoogleMail` → `web:google-mail-api` (calls)
- `web:useGoogleMail` → `route:GET /integrations/google` (http)
- `web:useGoogleMail` → `route:POST /integrations/google/connect` (http)
- `web:useGoogleMail` → `route:DELETE /integrations/google` (http)
- `web:useGoogleMail` → `route:POST /leads/:id/adhesion/email` (http)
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
- `route:GET /integrations/google` → `uc:GmailUseCases` (executes)
- `route:POST /integrations/google/connect` → `uc:GmailUseCases` (executes)
- `route:GET /integrations/google/callback` → `uc:GmailUseCases` (executes)
- `route:DELETE /integrations/google` → `uc:GmailUseCases` (executes)
- `route:POST /leads/:id/adhesion/email` → `uc:GmailUseCases` (executes)
- `route:POST /leads/:id/adhesion/email` → `perm:LEAD_READ` (requires)
- `uc:GmailUseCases` → `port:IGoogleAccountRepository` (depends)
- `uc:GmailUseCases` → `port:IGmailGateway` (depends)
- `uc:GmailUseCases` → `port:IOAuthStateSigner` (depends)
- `uc:GmailUseCases` → `port:IAdministratorRepository` (depends)
- `uc:GmailUseCases` → `port:ILeadAdhesionRepository` (depends)
- `uc:GmailUseCases` → `port:IStorageProvider` (depends)
- `uc:GmailUseCases` → `domain:resolveLeadScope` (uses)
- `uc:GmailUseCases` → `port:IActivityLogRepository` (writes)
- `repo:DrizzleApiKeyRepository` → `port:IApiKeyRepository` (implements)
- `repo:DrizzleGoogleAccountRepository` → `port:IGoogleAccountRepository` (implements)
- `adapter:GoogleGmailGateway` → `port:IGmailGateway` (implements)
- `adapter:HmacOAuthStateSigner` → `port:IOAuthStateSigner` (implements)
- `repo:DrizzleGoogleAccountRepository` → `adapter:TokenCipher` (uses)
- `repo:DrizzleApiKeyRepository` → `table:organization_api_keys` (writes)
- `repo:DrizzleGoogleAccountRepository` → `table:user_google_accounts` (writes)

## Permissões

- **API keys**: `INTEGRATION_MANAGE`, que só o Dono tem.
- **Webhook**: não há usuário. A organização é definida pela API key, buscada pelo hash, e o rate limit protege as chamadas por IP sem chave.
- **`/integrations/google*`**: só auth, por usuário e sem tenant. O callback é público e validado pelo `state` assinado.
- **E-mail da ficha**: exige auth + tenant + `LEAD_READ`, mais o escopo do lead.

## Eventos

- **Activity log**:
  - `organization.api_key_created` e `organization.api_key_revoked`;
  - `lead.adhesion_emailed`;
  - `lead.created`, no webhook, via CreateLead.
- **Webhook**:
  - gera a notificação `lead.received`;
  - oferece o lead à fila ou avisa os distribuidores (ver [leads.md](leads.md));
  - registra o uso da chave com `markUsed`.
- **Gmail**:
  - o envio falha por `invalid_grant` → a conta Google é removida;
  - a conta é desconectada → o token é revogado no Google.
- **Sem env do Google** (`main.ts`): as rotas respondem 503 `GMAIL_UNAVAILABLE`.

## Para mudar X, toque em…

- **Campo novo no webhook**:
  - zod em `webhooks.route.ts`;
  - `CreateWebhookLeadInput` em `create-webhook-lead.use-case.ts`;
  - documentação na `IntegracoesSection`.
- **Formato/limites da API key**:
  - `apps/api/src/lib/api-keys.ts`;
  - `WEBHOOK_RATE_LIMIT` em `webhooks.route.ts`;
  - `schema/organization-api-keys.ts`.
- **Conteúdo/anexos do e-mail da ficha**:
  - servidor: `gmail.use-cases.ts` (`sendAdhesion`);
  - front: `lib/adhesion-email.ts` e `AdhesionTab.tsx`.
- **Escopos OAuth / retorno do callback**:
  - `google-gmail.gateway.ts`;
  - `allowedReturnOrigins` em `google-mail.route.ts`;
  - a montagem em `apps/api/src/main.ts`.
- **Criptografia do token**: `token-cipher.ts` e `drizzle-google-account.repository.ts`.
