# Tarefas

Uma tarefa é atribuída a uma pessoa ou a um setor (`vendas`, `adm`, `pos_venda`). As tarefas de setor formam uma fila de onde os membros "pegam" o trabalho (claim).

Telas:
- web: `/app/tarefas`;
- PWA: `/m/tarefas`;
- cards de tarefa dentro do chat (ver [chat.md](chat.md)).

```mermaid
flowchart LR
  TP[TarefasPage] --> TM[TaskModal] & TFM[TaskFormModal]
  MTP[MobileTasksPage] --> TR[TaskRow] --> MTS[MobileTaskSheet]
  TP & TR & MTS --> UT[useTasks] --> TA[tasks-api] -->|/tasks| RT[tasks.route.ts]
  RT --> UC[List/Create/Update/Claim/DeleteTask UC] --> P[ITaskRepository] --> R[DrizzleTaskRepository] --> T[(tasks)]
  UC --> SC[resolveTaskScope]
  UC -->|setor| M[(organization_memberships.sectors)]
  UC -->|task.assigned / task.completed| N[(notifications)]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:TarefasPage` | page | `apps/web/src/pages/tarefas/TarefasPage.tsx:743` | `/app/tarefas`; `canAssign` = `task.assign` |
| `web:TaskModal` | component | `apps/web/src/pages/tarefas/TaskModal.tsx:213` | detalhe |
| `web:TaskFormModal` | component | `apps/web/src/pages/tarefas/TaskFormModal.tsx:65` | criar/editar; opção "Fila <setor>" |
| `web:MobileTasksPage` | page | `apps/web/src/pages/mobile/MobileTasksPage.tsx:26` | `/m/tarefas`: minhas + fila do setor |
| `web:TaskRow` | component | `apps/web/src/pages/mobile/TaskRow.tsx:21` | concluir / Pegar |
| `web:MobileTaskSheet` | component | `apps/web/src/pages/mobile/MobileTaskSheet.tsx:33` | criar/editar no PWA |
| `web:mobile-task` | lib | `apps/web/src/lib/mobile-task.ts:82` | `mobileTaskPayload`, `canEditTask`, `sectorAssignee` |
| `web:sectors` | lib | `apps/web/src/lib/sectors.ts:6` | `SECTORS` |
| `web:useTasksQuery` | hook | `apps/web/src/hooks/useTasks.ts:20` | |
| `web:useCreateTask` | hook | `apps/web/src/hooks/useTasks.ts:28` | |
| `web:useUpdateTask` | hook | `apps/web/src/hooks/useTasks.ts:45` | |
| `web:useDeleteTask` | hook | `apps/web/src/hooks/useTasks.ts:76` | |
| `web:useClaimTask` | hook | `apps/web/src/hooks/useTasks.ts:90` | |
| `web:tasks-api` | api-client | `apps/web/src/lib/tasks-api.ts:91` | list :95, create :99, update :107, delete :111, claim :116 |
| `route:GET /tasks` | route | `apps/api/src/routes/tasks.route.ts:150` | TASK_READ |
| `route:POST /tasks` | route | `apps/api/src/routes/tasks.route.ts:176` | TASK_CREATE; TASK_ASSIGN inline (:190) |
| `route:PATCH /tasks/:id` | route | `apps/api/src/routes/tasks.route.ts:218` | TASK_UPDATE; reatribuir exige TASK_ASSIGN (:233) |
| `route:POST /tasks/:id/claim` | route | `apps/api/src/routes/tasks.route.ts:262` | TASK_UPDATE; 409 se já foi pega, 403 se fora do setor |
| `route:DELETE /tasks/:id` | route | `apps/api/src/routes/tasks.route.ts:292` | TASK_DELETE |
| `uc:ListTasksUseCase` | use-case | `packages/application/src/tasks/list-tasks.use-case.ts:30` | |
| `uc:CreateTaskUseCase` | use-case | `packages/application/src/tasks/create-task.use-case.ts:43` | pessoa **ou** setor |
| `uc:UpdateTaskUseCase` | use-case | `packages/application/src/tasks/update-task.use-case.ts:22` | |
| `uc:ClaimTaskUseCase` | use-case | `packages/application/src/tasks/claim-task.use-case.ts:24` | exige TASK_ASSIGN ou o setor da tarefa |
| `uc:DeleteTaskUseCase` | use-case | `packages/application/src/tasks/delete-task.use-case.ts:16` | |
| `domain:resolveTaskScope` | domain-rule | `packages/application/src/tasks/task-scope.ts:15` | escopo OWN inclui os setores do membro |
| `domain:MemberSector` | domain-rule | `packages/domain/src/team/member-sector.ts:17` | `defaultSectorsForRole` :30 |
| `port:ITaskRepository` | port | `packages/application/src/ports/task.repository.ts:121` | `claim` :135 |
| `repo:DrizzleTaskRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-task.repository.ts:75` | `claim` :185 |
| `table:tasks` | table | `packages/infrastructure/src/database/schema/tasks.ts:34` | `assigned_sector`, `auto_key` (pós-venda) |
| `perm:TASK_READ` | permission | `packages/domain/src/auth/permission.ts:38` | |
| `perm:TASK_CREATE` | permission | `packages/domain/src/auth/permission.ts:39` | |
| `perm:TASK_UPDATE` | permission | `packages/domain/src/auth/permission.ts:40` | |
| `perm:TASK_DELETE` | permission | `packages/domain/src/auth/permission.ts:41` | |
| `perm:TASK_ASSIGN` | permission | `packages/domain/src/auth/permission.ts:45` | SELLER não tem |

## Arestas

- `web:TarefasPage` → `web:TaskModal` (renders)
- `web:TarefasPage` → `web:TaskFormModal` (renders)
- `web:TarefasPage` → `web:useTasksQuery` (uses)
- `web:TarefasPage` → `web:useClaimTask` (uses)
- `web:TaskFormModal` → `web:useCreateTask` (uses)
- `web:TaskFormModal` → `web:useUpdateTask` (uses)
- `web:MobileTasksPage` → `web:TaskRow` (renders)
- `web:MobileTasksPage` → `web:MobileTaskSheet` (renders)
- `web:MobileTasksPage` → `web:useTasksQuery` (uses)
- `web:TaskRow` → `web:MobileTaskSheet` (renders)
- `web:TaskRow` → `web:useClaimTask` (uses)
- `web:TaskRow` → `web:useUpdateTask` (uses)
- `web:MobileTaskSheet` → `web:mobile-task` (uses)
- `web:MobileTaskSheet` → `web:useCreateTask` (uses)
- `web:MobileTaskSheet` → `web:useDeleteTask` (uses)
- `web:useTasksQuery` → `web:tasks-api` (calls)
- `web:useTasksQuery` → `route:GET /tasks` (http)
- `web:useCreateTask` → `route:POST /tasks` (http)
- `web:useUpdateTask` → `route:PATCH /tasks/:id` (http)
- `web:useClaimTask` → `route:POST /tasks/:id/claim` (http)
- `web:useDeleteTask` → `route:DELETE /tasks/:id` (http)
- `route:GET /tasks` → `uc:ListTasksUseCase` (executes)
- `route:POST /tasks` → `uc:CreateTaskUseCase` (executes)
- `route:PATCH /tasks/:id` → `uc:UpdateTaskUseCase` (executes)
- `route:POST /tasks/:id/claim` → `uc:ClaimTaskUseCase` (executes)
- `route:DELETE /tasks/:id` → `uc:DeleteTaskUseCase` (executes)
- `route:GET /tasks` → `perm:TASK_READ` (requires)
- `route:POST /tasks` → `perm:TASK_CREATE` (requires)
- `route:POST /tasks` → `perm:TASK_ASSIGN` (requires)
- `route:PATCH /tasks/:id` → `perm:TASK_UPDATE` (requires)
- `route:PATCH /tasks/:id` → `perm:TASK_ASSIGN` (requires)
- `route:POST /tasks/:id/claim` → `perm:TASK_UPDATE` (requires)
- `route:DELETE /tasks/:id` → `perm:TASK_DELETE` (requires)
- `uc:ListTasksUseCase` → `domain:resolveTaskScope` (uses)
- `domain:resolveTaskScope` → `domain:resolveLeadScope` (uses)
- `uc:ListTasksUseCase` → `port:ITaskRepository` (depends)
- `uc:CreateTaskUseCase` → `port:ITaskRepository` (depends)
- `uc:CreateTaskUseCase` → `port:IMembershipRepository` (depends)
- `uc:CreateTaskUseCase` → `port:INotificationRepository` (emits)
- `uc:UpdateTaskUseCase` → `port:ITaskRepository` (depends)
- `uc:UpdateTaskUseCase` → `port:INotificationRepository` (emits)
- `uc:ClaimTaskUseCase` → `port:ITaskRepository` (depends)
- `uc:ClaimTaskUseCase` → `domain:MemberSector` (uses)
- `uc:DeleteTaskUseCase` → `port:ITaskRepository` (depends)
- `repo:DrizzleTaskRepository` → `port:ITaskRepository` (implements)
- `repo:DrizzleTaskRepository` → `table:tasks` (writes)

## Permissões

| Papel | Permissões de tarefa |
|---|---|
| SELLER | READ / CREATE / UPDATE / DELETE, **sem ASSIGN** |
| BACKOFFICE e MANAGER | todas, incluindo ASSIGN |
| ADMIN | todas |

- **Sem TASK_ASSIGN**:
  - a tarefa criada vai para quem a criou, e o setor é ignorado (`tasks.route.ts:190`);
  - reatribuir dá 403 (`tasks.route.ts:233`).
- **Claim**: exige TASK_ASSIGN ou pertencer ao setor da tarefa (`claim-task.use-case.ts:41`).
- **Setores do membro**: editados em `PUT /team/members/:userId/sectors`, com TEAM_ROLE_UPDATE (ver [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)).
- **Chat**: tarefa criada pelo chat **não** exige TASK_ASSIGN (ver [chat.md](chat.md)).

## Eventos

- **Notificações**:
  - `task.assigned` na criação: vai para a pessoa ou para todos do setor, nunca para quem criou (`create-task.use-case.ts:111`).
  - `task.assigned` na reatribuição (`update-task.use-case.ts:89`).
  - `task.completed`: vai para quem criou (`update-task.use-case.ts:101`).
  - Lembretes `task.due_soon` / `task.overdue`: gerados por SQL no sininho e no worker de push (ver [notificacoes-push.md](notificacoes-push.md)).
- **Activity log**: `task.created`, `task.completed`, `task.reopened`, `task.updated`, `task.claimed`, `task.deleted`. Alimenta o ranking de atividades e o XP.
- **Lead**: `tasks.lead_id` tem cascade, e o LeadModal lista as tarefas do lead.

## Para mudar X, toque em…

- **Novo tipo de tarefa** → `TaskType` em `lib/tasks-api.ts:7`, mais as opções em `TaskFormModal` e `MobileTaskSheet`. No banco, a coluna é texto livre.
- **Novo setor** → mexa nestes três lugares:
  - `packages/domain/src/team/member-sector.ts`;
  - `apps/web/src/lib/sectors.ts`;
  - se for ligado a um funil, `SECTOR_BY_FUNNEL_KIND` (`chat.use-cases.ts:46`).
- **Quem pode pegar da fila** → `claim-task.use-case.ts:41-44`.
- **Quem vê quais tarefas** → `task-scope.ts:15` + filtros em `drizzle-task.repository.ts`.
- **Quem é avisado** → `create-task.use-case.ts:127` e `update-task.use-case.ts:81-104`.
