# Notificações e Web Push

Todo aviso nasce como uma linha em `notifications`, gravada por `INotificationRepository.notify` a partir de um use case. Essa linha é consumida de duas formas:

- **Sininho / avisos (in-app):** `GET /notifications`, com polling de 60 s. No desktop, o `NotificationAlerts` toca som e mostra a notificação do navegador.
- **Push:** o worker `push-notifications` roda a cada 5 s, reivindica as linhas com `pushed_at` nulo e as envia via `web-push` para as `push_subscriptions` do usuário, respeitando as preferências dele.

```mermaid
flowchart LR
  UCs[use cases: tarefas, leads, chat, proposta, comissões] -->|notify| NR[INotificationRepository] --> N[(notifications)]
  NB[NotificationBell] & NA[NotificationAlerts] & MNP[MobileNotificationsPage] --> UN[useNotifications] -->|GET /notifications| NRt[notifications.route.ts] --> LN[ListNotificationsUseCase]
  LN -->|syncTaskReminders| N
  W[worker push-notifications 5s] --> D[DispatchPushNotificationsUseCase]
  D --> PO[IPushOutboxRepository] -->|claimPending / pushed_at| N
  D --> PS[IPushSubscriptionRepository] --> S[(push_subscriptions)]
  D --> SND[WebPushSender] --> SW[public/sw.js]
  SW -->|Aceitar/Recusar| PR[POST /lead-offers/push-response]
  PC[PushCard] --> UPN[usePushNotifications] --> WP[web-push lib] -->|/push/*| PRt[push.route.ts] --> PS
```

## Tipos de notificação

| Tipo | Onde é criado | Observação |
|---|---|---|
| `task.assigned` | `packages/application/src/tasks/create-task.use-case.ts:111`, `update-task.use-case.ts:89` | |
| `task.completed` | `packages/application/src/tasks/update-task.use-case.ts:101` | |
| `task.due_soon` / `task.overdue` | SQL em `drizzle-notification.repository.ts:66` (no sininho) e em `drizzle-push.repository.ts:93` (no worker) | janela de 1 h |
| `lead.received` | `create-webhook-lead.use-case.ts:96`, `notify-lead-distributors.ts:29` | |
| `lead.offered` | `offer-lead-to-queue.use-case.ts:79` | push com botões |
| `proposal.viewed` | `view-shared-proposal.use-case.ts:84` | |
| `chat.message` | `chat.use-cases.ts:266` | só push: filtrado do sininho |
| `commission.due` | `commission.use-cases.ts:469` (`NotifyCommissionsDueUseCase`) | só push; aviso de sexta (ver [comissoes.md](comissoes.md)) |

A fonte da verdade dos tipos é `NotificationType` em `ports/notification.repository.ts`. Também é preciso mexer em:
- `NOTIFICATION_TYPES` (`notification-preferences.ts`);
- os textos do push (`push-message.ts`);
- os textos in-app (`apps/web/src/lib/notification-format.ts`).

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:NotificationBell` | component | `apps/web/src/components/notifications/NotificationBell.tsx:157` | no AppLayout, HomePage e PerfilPage |
| `web:NotificationAlerts` | component | `apps/web/src/components/notifications/NotificationAlerts.tsx:26` | montado no `ProtectedRoute`; som + notificação do navegador |
| `web:MobileNotificationsPage` | page | `apps/web/src/pages/mobile/MobileNotificationsPage.tsx:43` | `/m/avisos` |
| `web:PushCard` | component | `apps/web/src/pages/mobile/PushCard.tsx:7` | ativar push no PWA |
| `web:NotificacoesView` | component | `apps/web/src/pages/config/ConfigPage.tsx:1771` | preferências (salvas via `PATCH /auth/me`) |
| `web:useNotificationsQuery` | hook | `apps/web/src/hooks/useNotifications.ts:21` | refetch 60 s, também em background |
| `web:useMarkNotificationRead` | hook | `apps/web/src/hooks/useNotifications.ts:59` | |
| `web:useMarkAllNotificationsRead` | hook | `apps/web/src/hooks/useNotifications.ts:75` | |
| `web:usePushNotifications` | hook | `apps/web/src/hooks/usePushNotifications.ts:19` | |
| `web:notifications-api` | api-client | `apps/web/src/lib/notifications-api.ts:44` | |
| `web:web-push` | lib | `apps/web/src/lib/web-push.ts:35` | `registerServiceWorker`, `subscribeToPush` :59 |
| `web:notification-format` | lib | `apps/web/src/lib/notification-format.ts:32` | texto e destino in-app |
| `web:notification-alerts` | lib | `apps/web/src/lib/notification-alerts.ts:8` | detecta as novas |
| `web:browser-notifications` | lib | `apps/web/src/lib/browser-notifications.ts:33` | |
| `web:notification-sound` | lib | `apps/web/src/lib/notification-sound.ts:38` | |
| `web:sw.js` | adapter | `apps/web/public/sw.js:23` | `push` :23, `notificationclick` :93; estático, sem plugin PWA no Vite |
| `route:GET /notifications` | route | `apps/api/src/routes/notifications.route.ts:55` | |
| `route:POST /notifications/read-all` | route | `apps/api/src/routes/notifications.route.ts:98` | chama o repo direto |
| `route:POST /notifications/:id/read` | route | `apps/api/src/routes/notifications.route.ts:112` | chama o repo direto |
| `route:GET /push/public-key` | route | `apps/api/src/routes/push.route.ts:37` | só auth |
| `route:POST /push/subscriptions` | route | `apps/api/src/routes/push.route.ts:41` | |
| `route:DELETE /push/subscriptions` | route | `apps/api/src/routes/push.route.ts:62` | |
| `uc:ListNotificationsUseCase` | use-case | `packages/application/src/notifications/list-notifications.use-case.ts:18` | sincroniza os lembretes e depois lista |
| `uc:DispatchPushNotificationsUseCase` | use-case | `packages/application/src/notifications/dispatch-push-notifications.use-case.ts:71` | sync → claim → preferências → mensagem → envio |
| `domain:buildPushMessage` | domain-rule | `packages/application/src/notifications/push-message.ts:129` | |
| `domain:notification-preferences` | domain-rule | `packages/application/src/notifications/notification-preferences.ts:49` | `resolveNotificationPreferences` |
| `port:INotificationRepository` | port | `packages/application/src/ports/notification.repository.ts:123` | `NotificationType` :39 |
| `port:IPushSubscriptionRepository` | port | `packages/application/src/ports/push.ports.ts:20` | |
| `port:IPushOutboxRepository` | port | `packages/application/src/ports/push.ports.ts:50` | |
| `port:IPushActionTokens` | port | `packages/application/src/ports/push.ports.ts:92` | |
| `port:IPushSender` | port | `packages/application/src/ports/push.ports.ts:100` | |
| `repo:DrizzleNotificationRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-notification.repository.ts:47` | |
| `repo:DrizzlePushSubscriptionRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-push.repository.ts:22` | |
| `repo:DrizzlePushOutboxRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-push.repository.ts:90` | `claimPending` :124 (atômico) |
| `adapter:WebPushSender` | adapter | `packages/infrastructure/src/push/web-push.sender.ts:24` | 404/410 → `gone` |
| `adapter:HmacPushActionTokens` | adapter | `apps/api/src/lib/push-action-tokens.ts:19` | token dos botões da oferta |
| `table:notifications` | table | `packages/infrastructure/src/database/schema/notifications.ts:25` | `pushed_at` |
| `table:push_subscriptions` | table | `packages/infrastructure/src/database/schema/push-subscriptions.ts:13` | |
| `table:users` | table | `packages/infrastructure/src/database/schema/users.ts:10` | `notification_preferences` (jsonb) |

## Arestas

- `web:NotificationBell` → `web:useNotificationsQuery` (uses)
- `web:NotificationBell` → `web:useMarkNotificationRead` (uses)
- `web:NotificationBell` → `web:useMarkAllNotificationsRead` (uses)
- `web:NotificationBell` → `web:notification-format` (uses)
- `web:NotificationAlerts` → `web:useNotificationsQuery` (uses)
- `web:NotificationAlerts` → `web:notification-alerts` (uses)
- `web:NotificationAlerts` → `web:notification-sound` (uses)
- `web:NotificationAlerts` → `web:browser-notifications` (uses)
- `web:MobileNotificationsPage` → `web:useNotificationsQuery` (uses)
- `web:MobileNotificationsPage` → `web:PushCard` (renders)
- `web:SellerHomePwa` → `web:PushCard` (renders)
- `web:PushCard` → `web:usePushNotifications` (uses)
- `web:usePushNotifications` → `web:web-push` (calls)
- `web:web-push` → `route:GET /push/public-key` (http)
- `web:web-push` → `route:POST /push/subscriptions` (http)
- `web:web-push` → `route:DELETE /push/subscriptions` (http)
- `web:web-push` → `web:sw.js` (registers)
- `web:sw.js` → `route:POST /lead-offers/push-response` (http)
- `web:useNotificationsQuery` → `web:notifications-api` (calls)
- `web:useNotificationsQuery` → `route:GET /notifications` (http)
- `web:useMarkNotificationRead` → `route:POST /notifications/:id/read` (http)
- `web:useMarkAllNotificationsRead` → `route:POST /notifications/read-all` (http)
- `route:GET /notifications` → `uc:ListNotificationsUseCase` (executes)
- `route:POST /notifications/read-all` → `port:INotificationRepository` (calls)
- `route:POST /notifications/:id/read` → `port:INotificationRepository` (calls)
- `route:POST /push/subscriptions` → `port:IPushSubscriptionRepository` (calls)
- `route:DELETE /push/subscriptions` → `port:IPushSubscriptionRepository` (calls)
- `route:POST /lead-offers/push-response` → `port:IPushActionTokens` (calls)
- `uc:ListNotificationsUseCase` → `port:INotificationRepository` (depends)
- `uc:DispatchPushNotificationsUseCase` → `port:IPushOutboxRepository` (depends)
- `uc:DispatchPushNotificationsUseCase` → `port:IPushSubscriptionRepository` (depends)
- `uc:DispatchPushNotificationsUseCase` → `port:IPushSender` (depends)
- `uc:DispatchPushNotificationsUseCase` → `port:IPushActionTokens` (depends)
- `uc:DispatchPushNotificationsUseCase` → `domain:buildPushMessage` (uses)
- `uc:DispatchPushNotificationsUseCase` → `domain:notification-preferences` (uses)
- `repo:DrizzleNotificationRepository` → `port:INotificationRepository` (implements)
- `repo:DrizzlePushSubscriptionRepository` → `port:IPushSubscriptionRepository` (implements)
- `repo:DrizzlePushOutboxRepository` → `port:IPushOutboxRepository` (implements)
- `adapter:WebPushSender` → `port:IPushSender` (implements)
- `adapter:HmacPushActionTokens` → `port:IPushActionTokens` (implements)
- `repo:DrizzleNotificationRepository` → `table:notifications` (writes)
- `repo:DrizzleNotificationRepository` → `table:tasks` (reads)
- `repo:DrizzlePushOutboxRepository` → `table:notifications` (writes)
- `repo:DrizzlePushOutboxRepository` → `table:users` (reads)
- `repo:DrizzlePushSubscriptionRepository` → `table:push_subscriptions` (writes)
- `uc:OfferLeadToQueueUseCase` → `port:INotificationRepository` (emits)
- `uc:ViewSharedProposalUseCase` → `port:INotificationRepository` (emits)
- `domain:notifyLeadDistributors` → `port:INotificationRepository` (emits)

## Permissões

- Nenhuma rota deste domínio usa `requirePermission`.
- `/notifications` exige auth + tenant. O escopo é destinatário = usuário + organização.
- `/push/*` exige só auth.
- `POST /lead-offers/push-response` é público, mas autorizado por um token HMAC assinado com a chave VAPID privada.
- As preferências são salvas em `PATCH /auth/me` (ver [auth.md](auth.md)).

## Eventos

- **Efeitos colaterais de escrita:**
  - Abrir o sininho grava os lembretes de prazo (`list-notifications.use-case.ts:23`).
  - O worker grava lembretes de todos os usuários e marca `pushed_at`.
  - Inscrições que respondem 404/410 são apagadas.
- **Idade máxima do push:** notificação com mais de 10 min não vai mais para push (`PUSH_MAX_AGE_MS`).
- **Sem VAPID:** sem `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, o worker e os tokens não sobem e `/push/public-key` devolve `null` (`apps/api/src/main.ts`).

## Para mudar X, toque em…

- **Novo tipo de notificação**, nesta ordem:
  1. `NotificationType` (`ports/notification.repository.ts:39`)
  2. `NOTIFICATION_TYPES` + defaults (`notification-preferences.ts`)
  3. os dois switches de `push-message.ts`
  4. `notification-format.ts` (texto e destino in-app)
  5. o `notify` no use case emissor
  6. o toggle em `ConfigPage` (`NotificacoesView`)
- **Texto/ações do push**:
  - `push-message.ts`;
  - botões da oferta em `dispatch-push-notifications.use-case.ts:87-97`;
  - handler em `apps/web/public/sw.js`.
- **Janela de "vence em breve"**: `TASK_DUE_SOON_WINDOW_MS` (`list-notifications.use-case.ts:9`). O SQL está duplicado e precisa ser alterado nos dois lugares: `drizzle-notification.repository.ts:66` e `drizzle-push.repository.ts:93`.
- **Esconder um tipo do sininho**: `PUSH_ONLY_TYPES` em `drizzle-notification.repository.ts:30` (hoje `chat.message` e `commission.due`).
- **Fluxo de inscrição**: `lib/web-push.ts:59`, `usePushNotifications.ts`, `PushCard.tsx` e `push.route.ts:41`.
