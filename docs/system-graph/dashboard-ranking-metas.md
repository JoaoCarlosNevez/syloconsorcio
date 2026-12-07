# Dashboard, ranking, metas, XP e activity log

Este mapa cobre as telas de acompanhamento de resultado:
- home por perfil (master, gestão e vendedor) no web e no PWA;
- ranking (`/app/ranking`);
- metas;
- perfil com XP, conquistas, ofensiva (streak) e engajamento;
- log de atividade em Configurações.

O `activity_log` é a fonte de streak, XP, conquistas e engajamento. Por isso, qualquer use case que chama `activityLog.record` alimenta essas métricas.

> **`MetasPage` (`/app/metas`) ainda é mock.** Ela usa `setTimeout` e não chama a API. As metas reais aparecem na home e no perfil, via `GET /team/goals/summary`.

```mermaid
flowchart LR
  HP[HomePage] -->|network.read| MH[MasterHome]
  HP -->|reports.read| MGH[ManagementHome] --> FC[FunnelChart]
  HP -->|senão| SH[SellerHome]
  MHP[MobileHomePage] -->|getMobileProfile| PH[Seller/Manager/Master/BackofficeHome PWA]
  RP[RankingPage] --> RT[RaceTrack]
  PP[PerfilPage]
  MH & MGH & SH & RP & PP & PH --> UD[useDashboard / useTeam] --> DA[dashboard-api / team-api]
  DA -->|/dashboard/*| DR[dashboard.route.ts]
  DA -->|/team/goals/summary, /team/me/personal-goal| TR[team.route.ts]
  DR --> UCs[Get*UseCase dashboard/*] --> Ps[IManagementDashboard / IEngagement / IAchievements / IStreak / ILead]
  Ps --> T[(activity_log, leads, funnels, tasks, memberships…)]
  CFG[ConfigPage AtividadeView] --> UA[useActivityQuery] -->|GET /activity| AR[activity.route.ts] --> AL[IActivityLogRepository]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:HomePage` | page | `apps/web/src/pages/home/HomePage.tsx:242` | `/app/home`; escolhe a home por permissão (:244-245) |
| `web:SellerHome` | component | `apps/web/src/pages/home/HomePage.tsx:249` | home do vendedor (desktop) |
| `web:ManagementHome` | page | `apps/web/src/pages/home/ManagementHome.tsx:619` | |
| `web:FunnelChart` | component | `apps/web/src/pages/home/FunnelChart.tsx:37` | |
| `web:MasterHome` | page | `apps/web/src/pages/home/MasterHome.tsx:247` | rede de representações |
| `web:MetasPage` | page | `apps/web/src/pages/metas/MetasPage.tsx:165` | **mock**, sem API |
| `web:RankingPage` | page | `apps/web/src/pages/ranking/RankingPage.tsx:262` | `/app/ranking` |
| `web:RaceTrack` | component | `apps/web/src/pages/ranking/RaceTrack.tsx:73` | lógica em `ranking/race.ts` |
| `web:PerfilPage` | page | `apps/web/src/pages/perfil/PerfilPage.tsx:763` | `/app/perfil`: XP, conquistas, streak, metas |
| `web:MobileHomePage` | page | `apps/web/src/pages/mobile/MobileHomePage.tsx:10` | `/m`; despacha por perfil |
| `web:SellerHomePwa` | page | `apps/web/src/pages/mobile/SellerHome.tsx:15` | |
| `web:ManagerHomePwa` | page | `apps/web/src/pages/mobile/ManagerHome.tsx:28` | |
| `web:MasterHomePwa` | page | `apps/web/src/pages/mobile/MasterHome.tsx:23` | |
| `web:BackofficeHomePwa` | page | `apps/web/src/pages/mobile/BackofficeHome.tsx:43` | sem dashboard API (funis/leads/tarefas) |
| `web:HomeParts` | component | `apps/web/src/pages/mobile/HomeParts.tsx:54` | HomeHeader, OfferCards :88, StatGrid :114, GoalBar :149 |
| `web:AtividadeView` | component | `apps/web/src/pages/config/ConfigPage.tsx:2508` | log de atividade |
| `web:useMyStreakQuery` | hook | `apps/web/src/hooks/useDashboard.ts:24` | |
| `web:useSalesRankingQuery` | hook | `apps/web/src/hooks/useDashboard.ts:32` | refetch 60 s |
| `web:useActivityRankingQuery` | hook | `apps/web/src/hooks/useDashboard.ts:42` | refetch 60 s |
| `web:useMyMonthlyStatsQuery` | hook | `apps/web/src/hooks/useDashboard.ts:56` | |
| `web:useManagementDashboardQuery` | hook | `apps/web/src/hooks/useDashboard.ts:65` | refetch 2 min |
| `web:useMasterDashboardQuery` | hook | `apps/web/src/hooks/useDashboard.ts:81` | refetch 2 min |
| `web:useMyEngagementQuery` | hook | `apps/web/src/hooks/useDashboard.ts:92` | |
| `web:useMyAchievementsQuery` | hook | `apps/web/src/hooks/useDashboard.ts:101` | |
| `web:useMyXpQuery` | hook | `apps/web/src/hooks/useDashboard.ts:110` | |
| `web:useSalesGoalsSummaryQuery` | hook | `apps/web/src/hooks/useTeam.ts:30` | |
| `web:useUpdateMyPersonalGoal` | hook | `apps/web/src/hooks/useTeam.ts:136` | |
| `web:useActivityQuery` | hook | `apps/web/src/hooks/useActivity.ts:9` | infinite query |
| `web:dashboard-api` | api-client | `apps/web/src/lib/dashboard-api.ts:31` | não há cliente para `/dashboard/master/representations/:id` |
| `web:activity-api` | api-client | `apps/web/src/lib/activity-api.ts:30` | `listActivity` |
| `web:achievement-badges` | lib | `apps/web/src/lib/achievement-badges.ts:87` | `toBadge` |
| `web:engagement-cards` | lib | `apps/web/src/lib/engagement-cards.ts:50` | |
| `web:sales-goals` | lib | `apps/web/src/lib/sales-goals.ts:17` | `toGoalProgressView` |
| `web:tier-art` | lib | `apps/web/src/lib/tier-art.ts:17` | `visibleTier`, gradientes de patente |
| `route:GET /dashboard/master` | route | `apps/api/src/routes/dashboard.route.ts:149` | NETWORK_READ |
| `route:GET /dashboard/master/representations/:id` | route | `apps/api/src/routes/dashboard.route.ts:176` | NETWORK_READ |
| `route:GET /dashboard/management` | route | `apps/api/src/routes/dashboard.route.ts:211` | REPORTS_READ; o recorte por papel fica no use case |
| `route:GET /dashboard/ranking/activities` | route | `apps/api/src/routes/dashboard.route.ts:252` | só auth + tenant |
| `route:GET /dashboard/ranking` | route | `apps/api/src/routes/dashboard.route.ts:276` | só auth + tenant |
| `route:GET /dashboard/me/xp` | route | `apps/api/src/routes/dashboard.route.ts:314` | |
| `route:GET /dashboard/me/achievements` | route | `apps/api/src/routes/dashboard.route.ts:328` | |
| `route:GET /dashboard/me/engagement` | route | `apps/api/src/routes/dashboard.route.ts:348` | |
| `route:GET /dashboard/me/streak` | route | `apps/api/src/routes/dashboard.route.ts:367` | |
| `route:GET /dashboard/me/monthly` | route | `apps/api/src/routes/dashboard.route.ts:377` | |
| `route:GET /team/goals/summary` | route | `apps/api/src/routes/team.route.ts:201` | só auth + tenant |
| `route:PUT /team/me/personal-goal` | route | `apps/api/src/routes/team.route.ts:220` | só auth + tenant |
| `route:GET /activity` | route | `apps/api/src/routes/activity.route.ts:52` | ACTIVITY_READ; chama o repo direto (sem use case) |
| `uc:GetManagementDashboardUseCase` | use-case | `packages/application/src/dashboard/get-management-dashboard.use-case.ts:282` | escopo org/equipe/supervisor/vendedor |
| `uc:GetMasterDashboardUseCase` | use-case | `packages/application/src/dashboard/get-master-dashboard.use-case.ts:128` | compõe Management por filial |
| `uc:GetMasterRepresentationDashboardUseCase` | use-case | `packages/application/src/dashboard/get-master-dashboard.use-case.ts:189` | |
| `uc:GetSalesRankingUseCase` | use-case | `packages/application/src/dashboard/get-sales-ranking.use-case.ts:63` | |
| `uc:GetActivityRankingUseCase` | use-case | `packages/application/src/dashboard/get-activity-ranking.use-case.ts:47` | |
| `uc:GetMyXpUseCase` | use-case | `packages/application/src/dashboard/get-my-xp.use-case.ts:143` | `XP_RULES` :28, `XP_LEVELS` :64 |
| `uc:GetMyAchievementsUseCase` | use-case | `packages/application/src/dashboard/get-my-achievements.use-case.ts:92` | `AchievementId` :23 |
| `uc:GetMyEngagementUseCase` | use-case | `packages/application/src/dashboard/get-my-engagement.use-case.ts:56` | janela de 30 dias |
| `uc:GetMyStreakUseCase` | use-case | `packages/application/src/dashboard/get-my-streak.use-case.ts:123` | `STREAK_ACTIONS` :19 |
| `uc:GetMyMonthlyStatsUseCase` | use-case | `packages/application/src/dashboard/get-my-monthly-stats.use-case.ts:39` | |
| `uc:GetSalesGoalsSummaryUseCase` | use-case | `packages/application/src/team/get-sales-goals-summary.use-case.ts:47` | |
| `uc:UpdateMyPersonalGoalUseCase` | use-case | `packages/application/src/team/update-my-personal-goal.use-case.ts:16` | |
| `port:IManagementDashboardRepository` | port | `packages/application/src/ports/management-dashboard.repository.ts:31` | |
| `port:IEngagementRepository` | port | `packages/application/src/ports/engagement.repository.ts:28` | |
| `port:IAchievementsRepository` | port | `packages/application/src/ports/achievements.repository.ts:9` | |
| `port:IStreakRepository` | port | `packages/application/src/ports/streak.repository.ts:11` | |
| `port:IActivityLogRepository` | port | `packages/application/src/ports/activity-log.repository.ts:109` | `ActivityAction` :15 |
| `repo:DrizzleManagementDashboardRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-management-dashboard.repository.ts:14` | |
| `repo:DrizzleEngagementRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-engagement.repository.ts:26` | |
| `repo:DrizzleAchievementsRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-achievements.repository.ts:9` | |
| `repo:DrizzleStreakRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-streak.repository.ts:11` | lê só `activity_log` |
| `repo:DrizzleActivityLogRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-activity-log.repository.ts:19` | `record` :22, `list` :34 |
| `table:activity_log` | table | `packages/infrastructure/src/database/schema/activity-log.ts:12` | |
| `perm:NETWORK_READ` | permission | `packages/domain/src/auth/permission.ts:55` | só org MASTER |
| `perm:REPORTS_READ` | permission | `packages/domain/src/auth/permission.ts:34` | |
| `perm:ACTIVITY_READ` | permission | `packages/domain/src/auth/permission.ts:37` | |

## Arestas

- `web:HomePage` → `web:MasterHome` (renders)
- `web:HomePage` → `web:ManagementHome` (renders)
- `web:HomePage` → `web:SellerHome` (renders)
- `web:ManagementHome` → `web:FunnelChart` (renders)
- `web:RankingPage` → `web:RaceTrack` (renders)
- `web:MobileHomePage` → `web:SellerHomePwa` (renders)
- `web:MobileHomePage` → `web:ManagerHomePwa` (renders)
- `web:MobileHomePage` → `web:MasterHomePwa` (renders)
- `web:MobileHomePage` → `web:BackofficeHomePwa` (renders)
- `web:SellerHomePwa` → `web:HomeParts` (renders)
- `web:ManagerHomePwa` → `web:HomeParts` (renders)
- `web:MasterHomePwa` → `web:HomeParts` (renders)
- `web:BackofficeHomePwa` → `web:HomeParts` (renders)
- `web:HomeParts` → `web:useMyLeadOffersQuery` (uses)
- `web:SellerHome` → `web:useSalesGoalsSummaryQuery` (uses)
- `web:SellerHome` → `web:useMyMonthlyStatsQuery` (uses)
- `web:SellerHome` → `web:sales-goals` (uses)
- `web:SellerHome` → `web:tier-art` (uses)
- `web:ManagementHome` → `web:useManagementDashboardQuery` (uses)
- `web:ManagerHomePwa` → `web:useManagementDashboardQuery` (uses)
- `web:MasterHome` → `web:useMasterDashboardQuery` (uses)
- `web:MasterHomePwa` → `web:useMasterDashboardQuery` (uses)
- `web:RankingPage` → `web:useSalesRankingQuery` (uses)
- `web:RankingPage` → `web:useActivityRankingQuery` (uses)
- `web:PerfilPage` → `web:useMyStreakQuery` (uses)
- `web:PerfilPage` → `web:useMyEngagementQuery` (uses)
- `web:PerfilPage` → `web:useMyAchievementsQuery` (uses)
- `web:PerfilPage` → `web:useMyXpQuery` (uses)
- `web:PerfilPage` → `web:useSalesGoalsSummaryQuery` (uses)
- `web:PerfilPage` → `web:useUpdateMyPersonalGoal` (uses)
- `web:PerfilPage` → `web:achievement-badges` (uses)
- `web:PerfilPage` → `web:engagement-cards` (uses)
- `web:MetasPage` → `web:tier-art` (uses)
- `web:AtividadeView` → `web:useActivityQuery` (uses)
- `web:useActivityQuery` → `web:activity-api` (calls)
- `web:useManagementDashboardQuery` → `web:dashboard-api` (calls)
- `web:useMasterDashboardQuery` → `route:GET /dashboard/master` (http)
- `web:useManagementDashboardQuery` → `route:GET /dashboard/management` (http)
- `web:useSalesRankingQuery` → `route:GET /dashboard/ranking` (http)
- `web:useActivityRankingQuery` → `route:GET /dashboard/ranking/activities` (http)
- `web:useMyXpQuery` → `route:GET /dashboard/me/xp` (http)
- `web:useMyAchievementsQuery` → `route:GET /dashboard/me/achievements` (http)
- `web:useMyEngagementQuery` → `route:GET /dashboard/me/engagement` (http)
- `web:useMyStreakQuery` → `route:GET /dashboard/me/streak` (http)
- `web:useMyMonthlyStatsQuery` → `route:GET /dashboard/me/monthly` (http)
- `web:useSalesGoalsSummaryQuery` → `route:GET /team/goals/summary` (http)
- `web:useUpdateMyPersonalGoal` → `route:PUT /team/me/personal-goal` (http)
- `web:useActivityQuery` → `route:GET /activity` (http)
- `route:GET /dashboard/master` → `uc:GetMasterDashboardUseCase` (executes)
- `route:GET /dashboard/master/representations/:id` → `uc:GetMasterRepresentationDashboardUseCase` (executes)
- `route:GET /dashboard/management` → `uc:GetManagementDashboardUseCase` (executes)
- `route:GET /dashboard/ranking` → `uc:GetSalesRankingUseCase` (executes)
- `route:GET /dashboard/ranking/activities` → `uc:GetActivityRankingUseCase` (executes)
- `route:GET /dashboard/me/xp` → `uc:GetMyXpUseCase` (executes)
- `route:GET /dashboard/me/achievements` → `uc:GetMyAchievementsUseCase` (executes)
- `route:GET /dashboard/me/engagement` → `uc:GetMyEngagementUseCase` (executes)
- `route:GET /dashboard/me/streak` → `uc:GetMyStreakUseCase` (executes)
- `route:GET /dashboard/me/monthly` → `uc:GetMyMonthlyStatsUseCase` (executes)
- `route:GET /team/goals/summary` → `uc:GetSalesGoalsSummaryUseCase` (executes)
- `route:PUT /team/me/personal-goal` → `uc:UpdateMyPersonalGoalUseCase` (executes)
- `route:GET /activity` → `port:IActivityLogRepository` (calls)
- `route:GET /dashboard/master` → `perm:NETWORK_READ` (requires)
- `route:GET /dashboard/master/representations/:id` → `perm:NETWORK_READ` (requires)
- `route:GET /dashboard/management` → `perm:REPORTS_READ` (requires)
- `route:GET /activity` → `perm:ACTIVITY_READ` (requires)
- `uc:GetMasterDashboardUseCase` → `uc:GetManagementDashboardUseCase` (calls)
- `uc:GetMasterRepresentationDashboardUseCase` → `uc:GetManagementDashboardUseCase` (calls)
- `uc:GetManagementDashboardUseCase` → `port:IManagementDashboardRepository` (depends)
- `uc:GetManagementDashboardUseCase` → `port:IFunnelRepository` (depends)
- `uc:GetManagementDashboardUseCase` → `port:IMembershipRepository` (depends)
- `uc:GetMyXpUseCase` → `uc:GetMyAchievementsUseCase` (calls)
- `uc:GetMyXpUseCase` → `port:IEngagementRepository` (depends)
- `uc:GetMyXpUseCase` → `port:IStreakRepository` (depends)
- `uc:GetMyXpUseCase` → `port:ILeadRepository` (depends)
- `uc:GetMyEngagementUseCase` → `port:IEngagementRepository` (depends)
- `uc:GetMyAchievementsUseCase` → `port:IAchievementsRepository` (depends)
- `uc:GetMyStreakUseCase` → `port:IStreakRepository` (depends)
- `uc:GetSalesRankingUseCase` → `port:ILeadRepository` (depends)
- `uc:GetSalesRankingUseCase` → `port:IStreakRepository` (depends)
- `uc:GetActivityRankingUseCase` → `port:ITaskRepository` (depends)
- `uc:GetActivityRankingUseCase` → `port:IStreakRepository` (depends)
- `uc:GetMyMonthlyStatsUseCase` → `port:ITaskRepository` (depends)
- `uc:GetMyMonthlyStatsUseCase` → `port:ILeadRepository` (depends)
- `uc:GetSalesGoalsSummaryUseCase` → `port:ILeadRepository` (depends)
- `uc:GetSalesGoalsSummaryUseCase` → `port:IMembershipRepository` (depends)
- `uc:UpdateMyPersonalGoalUseCase` → `port:IMembershipRepository` (depends)
- `repo:DrizzleManagementDashboardRepository` → `port:IManagementDashboardRepository` (implements)
- `repo:DrizzleEngagementRepository` → `port:IEngagementRepository` (implements)
- `repo:DrizzleAchievementsRepository` → `port:IAchievementsRepository` (implements)
- `repo:DrizzleStreakRepository` → `port:IStreakRepository` (implements)
- `repo:DrizzleActivityLogRepository` → `port:IActivityLogRepository` (implements)
- `repo:DrizzleManagementDashboardRepository` → `table:leads` (reads)
- `repo:DrizzleManagementDashboardRepository` → `table:lead_offers` (reads)
- `repo:DrizzleEngagementRepository` → `table:activity_log` (reads)
- `repo:DrizzleAchievementsRepository` → `table:activity_log` (reads)
- `repo:DrizzleStreakRepository` → `table:activity_log` (reads)
- `repo:DrizzleActivityLogRepository` → `table:activity_log` (writes)
- `uc:CreateLeadUseCase` → `port:IActivityLogRepository` (writes)
- `uc:UpdateLeadUseCase` → `port:IActivityLogRepository` (writes)
- `uc:CreateTaskUseCase` → `port:IActivityLogRepository` (writes)

## Permissões

| Tela / rota | Quem acessa |
|---|---|
| `/dashboard/master*` | só org MASTER (`NETWORK_READ`) |
| `/dashboard/management` | `REPORTS_READ` (ADMIN, MANAGER); o recorte por papel é feito no use case (`get-management-dashboard.use-case.ts:315`) |
| Ranking, `me/*`, metas pessoais | só auth + tenant |
| `/activity` | `ACTIVITY_READ` |
| Meta de vendas do membro | `TEAM_GOAL_UPDATE` (`PATCH /team/members/:userId`, ver [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)) |

- Home no front:
  - web: `HomePage.tsx:244-245`;
  - PWA: `getMobileProfile` em `lib/mobile-profile.ts`.

## Eventos

- Não há escrita própria, além da meta pessoal (`organization_memberships.personal_goal_cents`).
- `activity_log`:
  - é gravado por leads, tarefas, funis, equipe, envio da ficha por e-mail, configurações e api-keys;
  - é lido por streak, XP, conquistas e engajamento.
- O ranking faz polling de 60 s; a gestão e o master, de 2 min.

## Para mudar X, toque em…

- **XP / níveis** → `get-my-xp.use-case.ts:28-73`; no front, o tipo em `lib/dashboard-api.ts` e `PerfilPage.tsx`.
- **Nova conquista**:
  - `AchievementId` + lógica em `get-my-achievements.use-case.ts`;
  - `ACHIEVEMENT_XP` em `get-my-xp.use-case.ts`;
  - badge em `lib/achievement-badges.ts`;
  - se precisar de query nova: `IAchievementsRepository` + `DrizzleAchievementsRepository`.
- **Métrica do dashboard de gestão**, nesta ordem:
  1. `get-management-dashboard.use-case.ts`;
  2. port/repo de management-dashboard;
  3. tipo em `lib/dashboard-api.ts`;
  4. `ManagementHome.tsx` e `mobile/ManagerHome.tsx`.
- **Ligar a MetasPage à API** → `useSalesGoalsSummaryQuery` → `GET /team/goals/summary`.
- **Critério do ranking** → `get-sales-ranking.use-case.ts` / `get-activity-ranking.use-case.ts`; UI em `RankingPage.tsx` / `RaceTrack.tsx`.
- **O que conta para a ofensiva** → `STREAK_ACTIONS` em `get-my-streak.use-case.ts:19`.
