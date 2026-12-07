# Equipe, organização e permissões

Este mapa cobre:

- **Membros**: convite, remoção/reativação, papel, patente (tier), setores, supervisor e meta.
- **Configurações da organização**: branding e ícone.
- **Administradoras de consórcio**.
- **Painel de Super Admin** (`/app/admin`): representações, usuários de plataforma e arquivamento.
- **Modelo de autorização** usado em todo o sistema.

> Papéis: `ADMIN` = **Dono**, `MANAGER` = **Supervisor**, `BACKOFFICE` = ADM, `SELLER` = Vendedor.
> Super Admin **não é papel**: é a flag `users.is_platform_admin`.

```mermaid
flowchart LR
  subgraph Front
    CP[ConfigPage] --> EV[EquipeView / InviteModal / MemberDetailModal] --> UT[useTeam] --> TA[team-api]
    CP --> OV[OrganizacaoView] --> UOS[useOrganizationSettings] --> OSA[organization-settings-api]
    CP --> AS[AdministradorasSection] --> UA[useAdministrators] --> AA[administrators-api]
    AP[AdminPage / AdminOrganizationDetailPage] --> UO[useOrganizations] --> OA[organizations-api]
  end
  TA -->|/team/*| TR[team.route.ts] --> TUC[team/* use cases]
  OSA -->|/organization| OSR[organization-settings.route.ts]
  AA -->|/administrators| AR[administrators.route.ts]
  OA -->|/organizations/* platform admin| OR[organizations.route.ts] --> OUC[organizations/* use cases]
  TUC & OUC --> MR[IMembershipRepository] --> M[(organization_memberships)]
  OUC --> ORR[IOrganizationRepository] --> O[(organizations)]
  TUC & OUC --> AP2[IAuthProvider → SupabaseAuthAdapter]
  subgraph "Toda rota de negócio"
    A[authMiddleware] --> T[tenantMiddleware] --> MC[buildMembershipContext] --> PM[getPermissionsForMembership] --> RP[requirePermission]
  end
```

## Modelo de autorização

### Do pedido à permissão

1. **`authMiddleware`** (`apps/api/src/middleware/auth.middleware.ts:25`) recebe o Bearer token e o valida via `IAuthProvider.verifyToken`.
2. **`tenantMiddleware`** (`apps/api/src/middleware/tenant.middleware.ts:60`) lê o header `X-Organization-Id` e carrega a membership. O cache dura 15 s, então uma mudança de papel ou uma suspensão leva até 15 s para valer. Dois casos especiais:
   - Super Admin e membros de um Master ganham uma membership **sintética** de Dono (`apps/api/src/auth/synthetic-membership.ts:15`).
   - Para o Supervisor, carrega também `teamUserIds`.
3. **`getPermissionsForMembership`** (`apps/api/src/auth/permissions.ts:99`) monta as permissões. Em org MASTER, o tipo da org prevalece sobre o papel.
4. **`requirePermission(Permission.X)`** (`apps/api/src/middleware/permission.middleware.ts:13`) responde 403 `PERMISSION_DENIED` quando falta a permissão.
5. **`requirePlatformAdmin`** (`apps/api/src/middleware/platform-admin.middleware.ts:16`) protege as rotas de `/organizations/*`.

### Escopo de dados

`calculateDataScope` (`apps/api/src/auth/data-scope.ts:21`) define o escopo:

| Caso | Escopo |
|---|---|
| Org INCORPORADORA | `incorporadora` |
| Org MASTER | `master` |
| SELLER | `own` |
| Demais papéis | `representation` |

### Permissões por papel

| Papel | Permissões |
|---|---|
| **Dono (ADMIN)** | todas, exceto `NETWORK_READ` |
| **Supervisor (MANAGER)** | `LEAD_*` (inclusive ASSIGN/DELETE/MANAGE_LOST), `REPORTS_READ`, `ACTIVITY_READ`, `USER_INVITE`, `USER_REMOVE`, `TEAM_GOAL_UPDATE`, `TEAM_TIER_UPDATE`, `LEAD_QUEUE_MANAGE`, `COMMISSION_MANAGE`, `TASK_*` (inclusive ASSIGN) |
| **BACKOFFICE** | `LEAD_READ`/`CREATE`/`UPDATE`/`ASSIGN` e `TASK_*` (inclusive ASSIGN) |
| **SELLER** | `LEAD_READ`/`CREATE`/`UPDATE` e `TASK_READ`/`CREATE`/`UPDATE`/`DELETE` |
| **Qualquer papel numa org MASTER** | só `REPORTS_READ` e `NETWORK_READ` |

O Supervisor **não** tem `TEAM_ROLE_UPDATE`, `ORGANIZATION_UPDATE` nem `INTEGRATION_MANAGE`.

A tabela é **resumo**. A fonte da verdade é `apps/api/src/auth/permissions.ts`; o uso de `commission.manage` está em [comissoes.md](comissoes.md).

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:ConfigPage` | page | `apps/web/src/pages/config/ConfigPage.tsx:3192` | `/app/config`; seleção de view :3254-3278 |
| `web:EquipeView` | component | `apps/web/src/pages/config/ConfigPage.tsx:699` | |
| `web:InviteModal` | component | `apps/web/src/pages/config/ConfigPage.tsx:2622` | |
| `web:MemberDetailModal` | component | `apps/web/src/pages/config/ConfigPage.tsx:2842` | papel, supervisor, meta, patente, setores |
| `web:OrganizacaoView` | component | `apps/web/src/pages/config/ConfigPage.tsx:1906` | |
| `web:AdministradorasSection` | component | `apps/web/src/pages/config/AdministradorasSection.tsx:114` | `canManage` = `organization.update` |
| `web:AdminPage` | page | `apps/web/src/pages/admin/AdminPage.tsx:221` | `/app/admin`; guard `isPlatformAdmin` |
| `web:AdminOrganizationDetailPage` | page | `apps/web/src/pages/admin/AdminOrganizationDetailPage.tsx:198` | `/app/admin/:id` |
| `web:CreateRepresentationModal` | component | `apps/web/src/pages/admin/CreateRepresentationModal.tsx:9` | |
| `web:CreatePlatformUserModal` | component | `apps/web/src/pages/admin/CreatePlatformUserModal.tsx:7` | |
| `web:DeletePlatformUserModal` | component | `apps/web/src/pages/admin/DeletePlatformUserModal.tsx:6` | |
| `web:useTeamMembersQuery` | hook | `apps/web/src/hooks/useTeam.ts:22` | demais hooks no mesmo arquivo (:38–:136) |
| `web:useOrganizations` | hook | `apps/web/src/hooks/useOrganizations.ts:19` | hooks do Super Admin (:19–:91) |
| `web:useOrganizationSettings` | hook | `apps/web/src/hooks/useOrganizationSettings.ts:14` | |
| `web:useAdministrators` | hook | `apps/web/src/hooks/useAdministrators.ts:12` | |
| `web:team-api` | api-client | `apps/web/src/lib/team-api.ts:38` | |
| `web:organizations-api` | api-client | `apps/web/src/lib/organizations-api.ts:82` | |
| `web:organization-settings-api` | api-client | `apps/web/src/lib/organization-settings-api.ts:25` | |
| `web:administrators-api` | api-client | `apps/web/src/lib/administrators-api.ts:20` | |
| `route:GET /team/members` | route | `apps/api/src/routes/team.route.ts:188` | só auth + tenant |
| `route:POST /team/members` | route | `apps/api/src/routes/team.route.ts:245` | USER_INVITE |
| `route:DELETE /team/members/:userId` | route | `apps/api/src/routes/team.route.ts:293` | USER_REMOVE |
| `route:POST /team/members/:userId/reactivate` | route | `apps/api/src/routes/team.route.ts:334` | USER_REMOVE |
| `route:PATCH /team/members/:userId` | route | `apps/api/src/routes/team.route.ts:375` | TEAM_GOAL_UPDATE (meta de vendas) |
| `route:PUT /team/members/:userId/tier` | route | `apps/api/src/routes/team.route.ts:431` | TEAM_TIER_UPDATE |
| `route:PUT /team/members/:userId/sectors` | route | `apps/api/src/routes/team.route.ts:494` | TEAM_ROLE_UPDATE |
| `route:PUT /team/members/:userId/role` | route | `apps/api/src/routes/team.route.ts:538` | TEAM_ROLE_UPDATE |
| `route:PUT /team/members/:userId/supervisor` | route | `apps/api/src/routes/team.route.ts:600` | TEAM_ROLE_UPDATE |
| `route:GET /organization` | route | `apps/api/src/routes/organization-settings.route.ts:76` | |
| `route:PATCH /organization` | route | `apps/api/src/routes/organization-settings.route.ts:96` | ORGANIZATION_UPDATE |
| `route:POST /organization/icon` | route | `apps/api/src/routes/organization-settings.route.ts:149` | ORGANIZATION_UPDATE + White Label |
| `route:PATCH /organization/branding` | route | `apps/api/src/routes/organization-settings.route.ts:227` | ORGANIZATION_UPDATE + White Label |
| `route:GET /administrators` | route | `apps/api/src/routes/administrators.route.ts:90` | |
| `route:POST /administrators` | route | `apps/api/src/routes/administrators.route.ts:99` | ORGANIZATION_UPDATE |
| `route:PATCH /administrators/:id` | route | `apps/api/src/routes/administrators.route.ts:117` | ORGANIZATION_UPDATE |
| `route:DELETE /administrators/:id` | route | `apps/api/src/routes/administrators.route.ts:141` | ORGANIZATION_UPDATE |
| `route:GET /organizations` | route | `apps/api/src/routes/organizations.route.ts:131` | platform admin |
| `route:GET /organizations/members` | route | `apps/api/src/routes/organizations.route.ts:141` | usuários de plataforma |
| `route:POST /organizations/members` | route | `apps/api/src/routes/organizations.route.ts:186` | |
| `route:DELETE /organizations/members/:userId` | route | `apps/api/src/routes/organizations.route.ts:164` | |
| `route:POST /organizations` | route | `apps/api/src/routes/organizations.route.ts:220` | nova representação |
| `route:PATCH /organizations/:id` | route | `apps/api/src/routes/organizations.route.ts:263` | inclusive o master |
| `route:POST /organizations/:id/:action` | route | `apps/api/src/routes/organizations.route.ts:306` | `archive` / `restore` (loop) |
| `route:POST /organizations/:id/icon` | route | `apps/api/src/routes/organizations.route.ts:331` | |
| `route:GET /organizations/:id/members` | route | `apps/api/src/routes/organizations.route.ts:385` | |
| `uc:InviteTeamMemberUseCase` | use-case | `packages/application/src/team/invite-team-member.use-case.ts:29` | `canGrantRole`; cria o usuário no Supabase |
| `uc:RemoveTeamMemberUseCase` | use-case | `packages/application/src/team/remove-team-member.use-case.ts:28` | desativa; limpa os vínculos de supervisor |
| `uc:ReactivateTeamMemberUseCase` | use-case | `packages/application/src/team/reactivate-team-member.use-case.ts:19` | |
| `uc:UpdateTeamMemberSalesGoalUseCase` | use-case | `packages/application/src/team/update-team-member-sales-goal.use-case.ts:24` | |
| `uc:UpdateTeamMemberTierUseCase` | use-case | `packages/application/src/team/update-team-member-tier.use-case.ts:31` | só o SELLER tem patente |
| `uc:UpdateTeamMemberSectorsUseCase` | use-case | `packages/application/src/team/update-team-member-sectors.use-case.ts:18` | |
| `uc:UpdateTeamMemberRoleUseCase` | use-case | `packages/application/src/team/update-team-member-role.use-case.ts:27` | regras de Dono :35-50 |
| `uc:UpdateTeamMemberSupervisorUseCase` | use-case | `packages/application/src/team/update-team-member-supervisor.use-case.ts:24` | só o SELLER tem supervisor |
| `uc:CreateRepresentationUseCase` | use-case | `packages/application/src/organizations/create-representation.use-case.ts:49` | org + Dono + 3 funis |
| `uc:SetRepresentationMasterUseCase` | use-case | `packages/application/src/organizations/set-representation-master.use-case.ts:19` | |
| `uc:CreatePlatformUserUseCase` | use-case | `packages/application/src/organizations/create-platform-user.use-case.ts:32` | um único Dono por org |
| `uc:DeletePlatformUserUseCase` | use-case | `packages/application/src/organizations/delete-platform-user.use-case.ts:30` | |
| `domain:Role` | domain-rule | `packages/domain/src/auth/role.ts:10` | |
| `domain:Permission` | domain-rule | `packages/domain/src/auth/permission.ts:11` | |
| `domain:canGrantRole` | domain-rule | `packages/domain/src/auth/role-hierarchy.ts:17` | rank: SELLER 0, MANAGER/BACKOFFICE 1, ADMIN 2 |
| `domain:OrganizationType` | domain-rule | `packages/domain/src/auth/organization-type.ts:14` | INCORPORADORA, MASTER, REPRESENTACAO |
| `domain:DataScope` | domain-rule | `packages/domain/src/auth/data-scope.ts:12` | |
| `domain:MemberTier` | domain-rule | `packages/domain/src/team/member-tier.ts:11` | bronze → diamante; `roleHasTier` :29 |
| `lib:permissions.ts` | lib | `apps/api/src/auth/permissions.ts:99` | `getPermissionsForMembership` |
| `lib:data-scope.ts` | lib | `apps/api/src/auth/data-scope.ts:21` | `calculateDataScope` |
| `lib:membership-context.ts` | lib | `apps/api/src/auth/membership-context.ts:11` | `buildMembershipContext` |
| `lib:synthetic-membership.ts` | lib | `apps/api/src/auth/synthetic-membership.ts:15` | |
| `mw:auth` | middleware | `apps/api/src/middleware/auth.middleware.ts:25` | |
| `mw:tenant` | middleware | `apps/api/src/middleware/tenant.middleware.ts:60` | |
| `mw:permission` | middleware | `apps/api/src/middleware/permission.middleware.ts:13` | `requirePermission` |
| `mw:platform-admin` | middleware | `apps/api/src/middleware/platform-admin.middleware.ts:16` | |
| `port:IMembershipRepository` | port | `packages/application/src/ports/membership.repository.ts:69` | |
| `port:IOrganizationRepository` | port | `packages/application/src/ports/organization.repository.ts:67` | |
| `port:IAdministratorRepository` | port | `packages/application/src/ports/administrator.repository.ts:20` | |
| `repo:DrizzleMembershipRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-membership.repository.ts:75` | |
| `repo:DrizzleOrganizationRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-organization.repository.ts:68` | |
| `repo:DrizzleAdministratorRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-administrator.repository.ts:38` | |
| `table:organization_memberships` | table | `packages/infrastructure/src/database/schema/memberships.ts:28` | role, status, metas, tier, supervisor, sectors |
| `table:organizations` | table | `packages/infrastructure/src/database/schema/organizations.ts:15` | type, parent, branding, archived_at |
| `table:administrators` | table | `packages/infrastructure/src/database/schema/administrators.ts:15` | |
| `perm:USER_INVITE` | permission | `packages/domain/src/auth/permission.ts:21` | |
| `perm:USER_REMOVE` | permission | `packages/domain/src/auth/permission.ts:22` | |
| `perm:TEAM_GOAL_UPDATE` | permission | `packages/domain/src/auth/permission.ts:26` | |
| `perm:TEAM_TIER_UPDATE` | permission | `packages/domain/src/auth/permission.ts:29` | |
| `perm:TEAM_ROLE_UPDATE` | permission | `packages/domain/src/auth/permission.ts:33` | |

## Arestas

- `web:ConfigPage` → `web:EquipeView` (renders)
- `web:ConfigPage` → `web:OrganizacaoView` (renders)
- `web:ConfigPage` → `web:AdministradorasSection` (renders)
- `web:ConfigPage` → `web:FunnelsSection` (renders)
- `web:ConfigPage` → `web:FilaSection` (renders)
- `web:ConfigPage` → `web:AtividadeView` (renders)
- `web:ConfigPage` → `web:NotificacoesView` (renders)
- `web:EquipeView` → `web:InviteModal` (renders)
- `web:EquipeView` → `web:MemberDetailModal` (renders)
- `web:EquipeView` → `web:useTeamMembersQuery` (uses)
- `web:MemberDetailModal` → `web:useTeamMembersQuery` (uses)
- `web:useTeamMembersQuery` → `web:team-api` (calls)
- `web:useTeamMembersQuery` → `route:GET /team/members` (http)
- `web:InviteModal` → `route:POST /team/members` (http)
- `web:EquipeView` → `route:DELETE /team/members/:userId` (http)
- `web:EquipeView` → `route:POST /team/members/:userId/reactivate` (http)
- `web:MemberDetailModal` → `route:PATCH /team/members/:userId` (http)
- `web:MemberDetailModal` → `route:PUT /team/members/:userId/tier` (http)
- `web:MemberDetailModal` → `route:PUT /team/members/:userId/sectors` (http)
- `web:MemberDetailModal` → `route:PUT /team/members/:userId/role` (http)
- `web:MemberDetailModal` → `route:PUT /team/members/:userId/supervisor` (http)
- `web:OrganizacaoView` → `web:useOrganizationSettings` (uses)
- `web:useOrganizationSettings` → `web:organization-settings-api` (calls)
- `web:useOrganizationSettings` → `route:GET /organization` (http)
- `web:useOrganizationSettings` → `route:PATCH /organization` (http)
- `web:useOrganizationSettings` → `route:POST /organization/icon` (http)
- `web:useOrganizationSettings` → `route:PATCH /organization/branding` (http)
- `web:AdministradorasSection` → `web:useAdministrators` (uses)
- `web:useAdministrators` → `web:administrators-api` (calls)
- `web:useAdministrators` → `route:GET /administrators` (http)
- `web:useAdministrators` → `route:POST /administrators` (http)
- `web:useAdministrators` → `route:PATCH /administrators/:id` (http)
- `web:useAdministrators` → `route:DELETE /administrators/:id` (http)
- `web:AdminPage` → `web:CreateRepresentationModal` (renders)
- `web:AdminPage` → `web:CreatePlatformUserModal` (renders)
- `web:AdminPage` → `web:DeletePlatformUserModal` (renders)
- `web:AdminPage` → `web:useOrganizations` (uses)
- `web:AdminOrganizationDetailPage` → `web:useOrganizations` (uses)
- `web:useOrganizations` → `web:organizations-api` (calls)
- `web:useOrganizations` → `route:GET /organizations` (http)
- `web:useOrganizations` → `route:POST /organizations` (http)
- `web:useOrganizations` → `route:PATCH /organizations/:id` (http)
- `web:useOrganizations` → `route:POST /organizations/:id/:action` (http)
- `web:useOrganizations` → `route:POST /organizations/:id/icon` (http)
- `web:useOrganizations` → `route:GET /organizations/:id/members` (http)
- `web:useOrganizations` → `route:GET /organizations/members` (http)
- `web:useOrganizations` → `route:POST /organizations/members` (http)
- `web:useOrganizations` → `route:DELETE /organizations/members/:userId` (http)
- `route:POST /team/members` → `uc:InviteTeamMemberUseCase` (executes)
- `route:DELETE /team/members/:userId` → `uc:RemoveTeamMemberUseCase` (executes)
- `route:POST /team/members/:userId/reactivate` → `uc:ReactivateTeamMemberUseCase` (executes)
- `route:PATCH /team/members/:userId` → `uc:UpdateTeamMemberSalesGoalUseCase` (executes)
- `route:PUT /team/members/:userId/tier` → `uc:UpdateTeamMemberTierUseCase` (executes)
- `route:PUT /team/members/:userId/sectors` → `uc:UpdateTeamMemberSectorsUseCase` (executes)
- `route:PUT /team/members/:userId/role` → `uc:UpdateTeamMemberRoleUseCase` (executes)
- `route:PUT /team/members/:userId/supervisor` → `uc:UpdateTeamMemberSupervisorUseCase` (executes)
- `route:GET /team/members` → `port:IMembershipRepository` (calls)
- `route:POST /team/members` → `perm:USER_INVITE` (requires)
- `route:DELETE /team/members/:userId` → `perm:USER_REMOVE` (requires)
- `route:POST /team/members/:userId/reactivate` → `perm:USER_REMOVE` (requires)
- `route:PATCH /team/members/:userId` → `perm:TEAM_GOAL_UPDATE` (requires)
- `route:PUT /team/members/:userId/tier` → `perm:TEAM_TIER_UPDATE` (requires)
- `route:PUT /team/members/:userId/sectors` → `perm:TEAM_ROLE_UPDATE` (requires)
- `route:PUT /team/members/:userId/role` → `perm:TEAM_ROLE_UPDATE` (requires)
- `route:PUT /team/members/:userId/supervisor` → `perm:TEAM_ROLE_UPDATE` (requires)
- `route:PATCH /organization` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:POST /organization/icon` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:PATCH /organization/branding` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:POST /administrators` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:PATCH /administrators/:id` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:DELETE /administrators/:id` → `perm:ORGANIZATION_UPDATE` (requires)
- `route:PATCH /organization` → `port:IOrganizationRepository` (calls)
- `route:PATCH /organization/branding` → `port:IOrganizationRepository` (calls)
- `route:POST /organization/icon` → `port:IStorageProvider` (calls)
- `route:GET /administrators` → `port:IAdministratorRepository` (calls)
- `route:POST /administrators` → `port:IAdministratorRepository` (calls)
- `route:PATCH /administrators/:id` → `port:IAdministratorRepository` (calls)
- `route:DELETE /administrators/:id` → `port:IAdministratorRepository` (calls)
- `route:GET /organizations` → `mw:platform-admin` (requires)
- `route:POST /organizations` → `uc:CreateRepresentationUseCase` (executes)
- `route:PATCH /organizations/:id` → `uc:SetRepresentationMasterUseCase` (executes)
- `route:POST /organizations/members` → `uc:CreatePlatformUserUseCase` (executes)
- `route:DELETE /organizations/members/:userId` → `uc:DeletePlatformUserUseCase` (executes)
- `route:POST /organizations/:id/:action` → `port:IOrganizationRepository` (calls)
- `route:POST /organizations/:id/icon` → `port:IStorageProvider` (calls)
- `uc:InviteTeamMemberUseCase` → `domain:canGrantRole` (uses)
- `uc:InviteTeamMemberUseCase` → `port:IAuthProvider` (depends)
- `uc:InviteTeamMemberUseCase` → `port:IMembershipRepository` (depends)
- `uc:InviteTeamMemberUseCase` → `port:IActivityLogRepository` (writes)
- `uc:RemoveTeamMemberUseCase` → `domain:canGrantRole` (uses)
- `uc:RemoveTeamMemberUseCase` → `port:IMembershipRepository` (depends)
- `uc:ReactivateTeamMemberUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateTeamMemberSalesGoalUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateTeamMemberTierUseCase` → `domain:MemberTier` (uses)
- `uc:UpdateTeamMemberTierUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateTeamMemberSectorsUseCase` → `domain:MemberSector` (uses)
- `uc:UpdateTeamMemberSectorsUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateTeamMemberRoleUseCase` → `domain:Role` (uses)
- `uc:UpdateTeamMemberRoleUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateTeamMemberSupervisorUseCase` → `port:IMembershipRepository` (depends)
- `uc:CreateRepresentationUseCase` → `port:IOrganizationRepository` (depends)
- `uc:CreateRepresentationUseCase` → `port:IMembershipRepository` (depends)
- `uc:CreateRepresentationUseCase` → `port:IFunnelRepository` (depends)
- `uc:CreateRepresentationUseCase` → `port:IAuthProvider` (depends)
- `uc:SetRepresentationMasterUseCase` → `port:IOrganizationRepository` (depends)
- `uc:CreatePlatformUserUseCase` → `port:IAuthProvider` (depends)
- `uc:CreatePlatformUserUseCase` → `port:IMembershipRepository` (depends)
- `uc:DeletePlatformUserUseCase` → `port:IAuthProvider` (depends)
- `uc:DeletePlatformUserUseCase` → `port:IStorageProvider` (depends)
- `mw:tenant` → `lib:membership-context.ts` (uses)
- `mw:tenant` → `lib:synthetic-membership.ts` (uses)
- `lib:membership-context.ts` → `lib:permissions.ts` (uses)
- `lib:membership-context.ts` → `lib:data-scope.ts` (uses)
- `lib:permissions.ts` → `domain:Permission` (uses)
- `lib:permissions.ts` → `domain:Role` (uses)
- `lib:permissions.ts` → `domain:OrganizationType` (uses)
- `lib:data-scope.ts` → `domain:DataScope` (uses)
- `mw:permission` → `domain:Permission` (uses)
- `repo:DrizzleMembershipRepository` → `port:IMembershipRepository` (implements)
- `repo:DrizzleOrganizationRepository` → `port:IOrganizationRepository` (implements)
- `repo:DrizzleAdministratorRepository` → `port:IAdministratorRepository` (implements)
- `repo:DrizzleMembershipRepository` → `table:organization_memberships` (writes)
- `repo:DrizzleOrganizationRepository` → `table:organizations` (writes)
- `repo:DrizzleAdministratorRepository` → `table:administrators` (writes)

## Onde as permissões são checadas

### Por `requirePermission`

| Permissão | Onde |
|---|---|
| USER_INVITE | `team.route.ts:248` |
| USER_REMOVE | `team.route.ts:296`, `team.route.ts:337` |
| TEAM_GOAL_UPDATE | `team.route.ts:381` |
| TEAM_TIER_UPDATE | `team.route.ts:437` |
| TEAM_ROLE_UPDATE | `team.route.ts:500`, `team.route.ts:544`, `team.route.ts:606` |
| ORGANIZATION_UPDATE | `organization-settings.route.ts:73`, `administrators.route.ts:81` (só escritas) |

### Outras checagens

- **Só auth + tenant**: `GET /team/members`, `GET /team/goals/summary`, `PUT /team/me/personal-goal`, `GET /organization` e `GET /administrators`.
- **Platform admin**: todas as rotas de `/organizations/*`.
- **Inline nos use cases**:
  - `canGrantRole`: invite, remove, reactivate, sales-goal e tier;
  - regras de Dono: não muda o próprio papel, só o Super Admin muda o papel de outro Dono e a org nunca fica sem Dono;
  - White Label: `organization-settings.route.ts:165` e `organization-settings.route.ts:248`.
- **Front** (gates só de UI):
  - `ConfigPage.tsx:392` (`canManageMember`, com um `ROLE_RANK` próprio);
  - `AppLayout.tsx:499` (`item.permission`);
  - `AdminPage.tsx:221`.
  - Atenção: `ConfigPage.tsx:1940` e `ConfigPage.tsx:3217` checam por **Role**, não por Permission, contra a regra de `permission.ts`.

## Eventos

- **Activity log**:
  - `team.member_invited`, `team.member_removed`, `team.member_reactivated`;
  - `team.goal_updated`, `team.tier_updated`, `team.sectors_updated`, `team.role_updated`, `team.supervisor_updated`;
  - `organization.goal_updated`, `organization.updated`, `organization.icon_updated`, `organization.branding_updated`.
- **Supabase Auth**: convite, representação e usuário de plataforma criam o usuário; `DeletePlatformUser` remove.
- **Arquivar/restaurar organização**: gera só log de aplicação, sem activity log.

## Para mudar X, toque em…

- **Nova permissão**:
  1. Declare em `packages/domain/src/auth/permission.ts`. O Dono herda automaticamente.
  2. Inclua nas listas de `apps/api/src/auth/permissions.ts`.
  3. Use `requirePermission` na rota.
  4. Adicione o gate no front (`AppLayout.tsx` / `ConfigPage.tsx` / `lib/mobile-profile.ts`).
- **Quem pode convidar/remover quem**: `role-hierarchy.ts` (`ROLE_RANK`). Espelhe em `ConfigPage.tsx:392`.
- **Novo campo do membro**:
  1. `schema/memberships.ts`
  2. `ports/membership.repository.ts`
  3. `drizzle-membership.repository.ts`
  4. Use case em `packages/application/src/team`
  5. `team.route.ts`
  6. `lib/team-api.ts`
  7. `hooks/useTeam.ts`
  8. `MemberDetailModal`
- **Patentes (cores/rótulos)**: `packages/ui/src/components/tier-badge/tiers.ts`. A regra de quem tem patente está em `member-tier.ts`.
- **Branding/White Label**: `organization-settings.route.ts`, `ConfigPage` (`OrganizacaoView`) e a coluna `branding` de `organizations`.
- **Nova ação de Super Admin**:
  1. Rota em `organizations.route.ts`, com `requirePlatformAdmin`
  2. `lib/organizations-api.ts`
  3. `hooks/useOrganizations.ts`
  4. `AdminPage` / `AdminOrganizationDetailPage`
- **Acesso sintético** (Super Admin/Master): `tenant.middleware.ts`, `synthetic-membership.ts` e `GET /auth/memberships` (ver [auth.md](auth.md)).
