# Chat interno

O chat tem dois tipos de conversa:

- **por cliente**: ligada aos leads do cliente; os participantes são os donos dos leads e os membros do setor do funil;
- **direta**: entre duas pessoas (DM).

Mensagens podem virar tarefa ("Pendência").

| Onde | Rota / componente |
|---|---|
| Web | `/app/chat`, `/app/chat/:conversationId` |
| PWA | `/m/chat`, `/m/chat/:conversationId` |
| Dentro do lead | aba Chat do `LeadModal` (`LeadChatPanel`) |

```mermaid
flowchart LR
  CP[ChatPage] & MCP[MobileConversationPage] & LCP[LeadChatPanel] --> CT[ChatThread]
  CT --> CTM[ChatTaskModal]
  MCL[MobileChatPage] --> UC
  CT --> UC[useChat] --> CA[chat-api] -->|/chat/*| R[chat.route.ts] --> CU[ChatUseCases]
  CT --> UCT[useChatTaskActions] -->|/tasks/:id/claim, PATCH /tasks/:id| TR[tasks.route.ts]
  CU --> P[IChatRepository] --> DR[DrizzleChatRepository] --> T[(chat_conversations / chat_participants / chat_messages)]
  CU -->|createTaskFromChat| CTU[CreateTaskUseCase]
  CU -->|chat.message, só push| N[(notifications)]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:ChatPage` | page | `apps/web/src/pages/chat/ChatPage.tsx:123` | `/app/chat` |
| `web:ChatThread` | component | `apps/web/src/components/chat/ChatThread.tsx:177` | mensagens, envio, card de tarefa |
| `web:ChatTaskModal` | component | `apps/web/src/components/chat/ChatTaskModal.tsx:21` | criar tarefa a partir do chat |
| `web:SendAboutClientModal` | component | `apps/web/src/components/chat/SendAboutClientModal.tsx:19` | DM sobre um lead |
| `web:LeadChatPanel` | component | `apps/web/src/pages/kanban/LeadChatPanel.tsx:14` | aba Chat do LeadModal |
| `web:MobileChatPage` | page | `apps/web/src/pages/mobile/MobileChatPage.tsx:25` | `/m/chat` |
| `web:MobileConversationPage` | page | `apps/web/src/pages/mobile/MobileConversationPage.tsx:13` | `/m/chat/:conversationId` |
| `web:useChatUnread` | hook | `apps/web/src/hooks/useChat.ts:27` | polling 20 s (AppLayout/MobileLayout) |
| `web:useConversations` | hook | `apps/web/src/hooks/useChat.ts:36` | |
| `web:useChatMessages` | hook | `apps/web/src/hooks/useChat.ts:53` | polling 4 s |
| `web:useClientConversation` | hook | `apps/web/src/hooks/useChat.ts:63` | |
| `web:useOpenClientConversation` | hook | `apps/web/src/hooks/useChat.ts:73` | |
| `web:useOpenDirectConversation` | hook | `apps/web/src/hooks/useChat.ts:86` | |
| `web:useSendMessage` | hook | `apps/web/src/hooks/useChat.ts:110` | |
| `web:useMarkConversationRead` | hook | `apps/web/src/hooks/useChat.ts:121` | |
| `web:useCreateChatTask` | hook | `apps/web/src/hooks/useChat.ts:133` | |
| `web:useSendDirectAboutLead` | hook | `apps/web/src/hooks/useChat.ts:147` | |
| `web:useChatTaskActions` | hook | `apps/web/src/hooks/useChatTaskActions.ts:8` | Pegar / Concluir via rotas de tarefas |
| `web:chat-api` | api-client | `apps/web/src/lib/chat-api.ts:59` | uma função por endpoint (:60–:124) |
| `route:GET /chat/conversations` | route | `apps/api/src/routes/chat.route.ts:123` | `list` |
| `route:GET /chat/unread` | route | `apps/api/src/routes/chat.route.ts:128` | `unreadCount` |
| `route:POST /chat/conversations/client` | route | `apps/api/src/routes/chat.route.ts:132` | `openClient` |
| `route:POST /chat/conversations/direct` | route | `apps/api/src/routes/chat.route.ts:144` | `openDirect` |
| `route:GET /chat/conversations/:id` | route | `apps/api/src/routes/chat.route.ts:158` | `summary` |
| `route:GET /chat/conversations/:id/messages` | route | `apps/api/src/routes/chat.route.ts:165` | `messages` |
| `route:POST /chat/conversations/:id/messages` | route | `apps/api/src/routes/chat.route.ts:178` | `send` |
| `route:POST /chat/conversations/:id/read` | route | `apps/api/src/routes/chat.route.ts:198` | `markRead` |
| `route:POST /chat/conversations/:id/tasks` | route | `apps/api/src/routes/chat.route.ts:205` | `createTaskFromChat` |
| `route:POST /chat/direct-messages` | route | `apps/api/src/routes/chat.route.ts:229` | `sendDirectAboutLead` |
| `uc:ChatUseCases` | use-case | `packages/application/src/chat/chat.use-cases.ts:109` | ver os métodos abaixo |
| `domain:SECTOR_BY_FUNNEL_KIND` | domain-rule | `packages/application/src/chat/chat.use-cases.ts:46` | BACKOFFICE→adm, POST_SALE→pos_venda |
| `port:IChatRepository` | port | `packages/application/src/ports/chat.repository.ts:93` | |
| `repo:DrizzleChatRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-chat.repository.ts:119` | `addMessage` :343, `markRead` :399, `countUnreadConversations` :412 |
| `table:chat_conversations` | table | `packages/infrastructure/src/database/schema/chat.ts:26` | |
| `table:chat_participants` | table | `packages/infrastructure/src/database/schema/chat.ts:49` | guarda o "lido até" |
| `table:chat_messages` | table | `packages/infrastructure/src/database/schema/chat.ts:67` | `kind` text/task, `taskId`, `leadId` |

Métodos de `ChatUseCases` (`chat.use-cases.ts`):

| Método | Linha | Observação |
|---|---|---|
| `openClient` | :126 | |
| `openDirect` | :142 | |
| `list` | :163 | |
| `unreadCount` | :175 | |
| `summary` | :184 | |
| `messages` | :192 | |
| `markRead` | :200 | |
| `send` | :209 | |
| `sendDirectAboutLead` | :221 | |
| `post` | :241 | privado; notifica |
| `createTaskFromChat` | :280 | |
| `access` | :339 | privado |
| `recipients` | :363 | privado |
| `canFollow` | :403 | |

## Arestas

- `web:ChatPage` → `web:ChatThread` (renders)
- `web:ChatPage` → `web:useConversations` (uses)
- `web:ChatPage` → `web:useOpenDirectConversation` (uses)
- `web:MobileChatPage` → `web:useConversations` (uses)
- `web:MobileConversationPage` → `web:ChatThread` (renders)
- `web:LeadChatPanel` → `web:ChatThread` (renders)
- `web:LeadChatPanel` → `web:useClientConversation` (uses)
- `web:LeadModal` → `web:LeadChatPanel` (renders)
- `web:LeadModal` → `web:SendAboutClientModal` (renders)
- `web:MobileLeadPage` → `web:SendAboutClientModal` (renders)
- `web:MobileLeadPage` → `web:useOpenClientConversation` (uses)
- `web:ChatThread` → `web:ChatTaskModal` (renders)
- `web:ChatThread` → `web:useChatMessages` (uses)
- `web:ChatThread` → `web:useSendMessage` (uses)
- `web:ChatThread` → `web:useMarkConversationRead` (uses)
- `web:ChatThread` → `web:useChatTaskActions` (uses)
- `web:ChatTaskModal` → `web:useCreateChatTask` (uses)
- `web:SendAboutClientModal` → `web:useSendDirectAboutLead` (uses)
- `web:useChatTaskActions` → `web:useClaimTask` (uses)
- `web:useChatTaskActions` → `web:useUpdateTask` (uses)
- `web:useConversations` → `web:chat-api` (calls)
- `web:useConversations` → `route:GET /chat/conversations` (http)
- `web:useChatUnread` → `route:GET /chat/unread` (http)
- `web:useOpenClientConversation` → `route:POST /chat/conversations/client` (http)
- `web:useClientConversation` → `route:POST /chat/conversations/client` (http)
- `web:useOpenDirectConversation` → `route:POST /chat/conversations/direct` (http)
- `web:useChatMessages` → `route:GET /chat/conversations/:id/messages` (http)
- `web:useSendMessage` → `route:POST /chat/conversations/:id/messages` (http)
- `web:useMarkConversationRead` → `route:POST /chat/conversations/:id/read` (http)
- `web:useCreateChatTask` → `route:POST /chat/conversations/:id/tasks` (http)
- `web:useSendDirectAboutLead` → `route:POST /chat/direct-messages` (http)
- `route:GET /chat/conversations` → `uc:ChatUseCases` (executes)
- `route:GET /chat/unread` → `uc:ChatUseCases` (executes)
- `route:POST /chat/conversations/client` → `uc:ChatUseCases` (executes)
- `route:POST /chat/conversations/direct` → `uc:ChatUseCases` (executes)
- `route:GET /chat/conversations/:id` → `uc:ChatUseCases` (executes)
- `route:GET /chat/conversations/:id/messages` → `uc:ChatUseCases` (executes)
- `route:POST /chat/conversations/:id/messages` → `uc:ChatUseCases` (executes)
- `route:POST /chat/conversations/:id/read` → `uc:ChatUseCases` (executes)
- `route:POST /chat/conversations/:id/tasks` → `uc:ChatUseCases` (executes)
- `route:POST /chat/direct-messages` → `uc:ChatUseCases` (executes)
- `uc:ChatUseCases` → `port:IChatRepository` (depends)
- `uc:ChatUseCases` → `uc:CreateTaskUseCase` (calls)
- `uc:ChatUseCases` → `domain:resolveLeadScope` (uses)
- `uc:ChatUseCases` → `domain:SECTOR_BY_FUNNEL_KIND` (uses)
- `uc:ChatUseCases` → `port:IMembershipRepository` (depends)
- `uc:ChatUseCases` → `port:INotificationRepository` (emits)
- `repo:DrizzleChatRepository` → `port:IChatRepository` (implements)
- `repo:DrizzleChatRepository` → `table:chat_conversations` (writes)
- `repo:DrizzleChatRepository` → `table:chat_participants` (writes)
- `repo:DrizzleChatRepository` → `table:chat_messages` (writes)
- `repo:DrizzleChatRepository` → `table:leads` (reads)

## Permissões

- Nenhuma rota de chat usa `requirePermission`. Elas passam só por auth + tenant (`chat.route.ts:120`), e quem decide o acesso é `ChatUseCases.access` (`chat.use-cases.ts:339`):
  - **conversa direta**: só participantes da mesma organização;
  - **conversa de cliente**: só quem enxerga algum lead do cliente (`resolveLeadScope`).
  - Sem acesso, a resposta é 404.
- Um SELLER só acompanha a conversa de cliente se for dono de algum lead dela (`canFollow` :403).
- Tarefa criada pelo chat chama `CreateTaskUseCase` direto, **sem TASK_ASSIGN**: qualquer membro pode pedir para qualquer pessoa ou setor.
- Pegar ou concluir pelo card usa as rotas de tarefas, que exigem TASK_UPDATE + a regra de setor.

## Eventos

- **Notificação `chat.message`**: criada em `post()` (`chat.use-cases.ts:262`) para os destinatários de `recipients()`. Ela é só para push e fica filtrada do sininho (ver [notificacoes-push.md](notificacoes-push.md)).
- **Tarefa pelo chat**: gera `task.assigned` + `task.created`, e quem a recebe vira participante da conversa.
- **Não lidas**: `markRead` faz upsert em `chat_participants`; o contador vem de `countUnreadConversations`.
- O chat não grava activity log.

## Para mudar X, toque em…

- **Quem é avisado** → `recipients` / `canFollow` (`chat.use-cases.ts:363`, `:403`) e `SECTOR_BY_FUNNEL_KIND` (:46).
- **Texto do push** → bloco de notify em `chat.use-cases.ts:262-273` e `notifications/push-message.ts`.
- **Tarefa criada pelo chat** → `createTaskFromChat` (`chat.use-cases.ts:280`), zod em `chat.route.ts:52` e `ChatTaskModal.tsx`.
- **Polling** → `OPEN_CONVERSATION_REFETCH_MS` / `LIST_REFETCH_MS` em `hooks/useChat.ts:23-25`.
- **Novo endpoint**, nesta ordem:
  1. método em `ChatUseCases`;
  2. `IChatRepository`;
  3. `DrizzleChatRepository`;
  4. `chat.route.ts`;
  5. `chat-api.ts`;
  6. `useChat.ts`;
  7. `NO_OP_CHAT_REPOSITORY` em `apps/api/src/app.ts`.
