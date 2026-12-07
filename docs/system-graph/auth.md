# Autenticação, sessão e perfil

O login usa **Supabase Auth direto do front** e não passa pela API. A sessão fica no `sessionStorage`; quando o app está instalado como PWA, fica no `localStorage`.

O `api-client` injeta dois headers em toda chamada:
- `Authorization: Bearer <token>`;
- `X-Organization-Id`, com a organização ativa.

A API valida o token no `authMiddleware` (ver [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)).

```mermaid
flowchart LR
  LP[LoginPage / MobileLoginPage] --> UA[useAuth] --> SB[lib/supabase.ts] --> SA[(Supabase Auth)]
  PR[ProtectedRoute] --> UA
  AC[api-client] -->|getSession → Bearer + X-Organization-Id| API[Fastify]
  UCU[useCurrentUser] --> AC -->|/auth/me, /auth/me/avatar| AR[auth.route.ts]
  UAO[useActiveOrganization] --> AC -->|/auth/memberships| AR
  AR --> MW[authMiddleware → SupabaseAuthAdapter.verifyToken]
  AR --> UR[IUserRepository] --> U[(users)]
  AR --> ST[IStorageProvider avatar]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:supabase` | lib | `apps/web/src/lib/supabase.ts:67` | adapter de storage :43; `persistSession`/`autoRefreshToken` |
| `web:api-client` | api-client | `apps/web/src/lib/api-client.ts:95` | Bearer :60, `X-Organization-Id` :64; `ApiError` :20 |
| `web:useAuth` | hook | `apps/web/src/hooks/useAuth.ts:71` | `signInWithPassword` :46; `signOut({scope:'local'})` :65; limpa o cache do React Query |
| `web:useCurrentUser` | hook | `apps/web/src/hooks/useCurrentUser.ts:46` | `useUpdateMyProfile` :57, `useUploadMyAvatar` :68, `useRemoveMyAvatar` :82 |
| `web:useActiveOrganization` | hook | `apps/web/src/hooks/useOrganization.ts:67` | org ativa no `localStorage` |
| `web:useChangePassword` | hook | `apps/web/src/hooks/useChangePassword.ts:87` | reautentica; derruba as outras sessões |
| `web:ProtectedRoute` | component | `apps/web/src/components/auth/ProtectedRoute.tsx:18` | envolve `/app`; monta `NotificationAlerts` e `LeadOfferPrompt` |
| `web:LoginPage` | page | `apps/web/src/pages/login/LoginPage.tsx:236` | `/login` |
| `web:MobileLoginPage` | page | `apps/web/src/pages/mobile/MobileLoginPage.tsx:11` | renderizada pelo `MobileLayout` sem sessão |
| `web:AvatarCropDialog` | component | `apps/web/src/components/avatar-crop/AvatarCropDialog.tsx:83` | PerfilPage / MobileProfilePage |
| `route:GET /auth/me` | route | `apps/api/src/routes/auth.route.ts:102` | inclui as preferências de notificação |
| `route:PATCH /auth/me` | route | `apps/api/src/routes/auth.route.ts:112` | perfil + `notificationPreferences` |
| `route:POST /auth/me/avatar` | route | `apps/api/src/routes/auth.route.ts:130` | |
| `route:DELETE /auth/me/avatar` | route | `apps/api/src/routes/auth.route.ts:173` | |
| `route:GET /auth/memberships` | route | `apps/api/src/routes/auth.route.ts:200` | Super Admin/Master veem todas as orgs |
| `route:GET /auth/context` | route | `apps/api/src/routes/auth.route.ts:230` | auth + tenant; **o web não chama** |
| `route:POST /auth/logout` | route | `apps/api/src/routes/auth.route.ts:239` | **o web não chama** (logout só local) |
| `port:IAuthProvider` | port | `packages/application/src/ports/auth.provider.ts:35` | |
| `port:IUserRepository` | port | `packages/application/src/ports/user.repository.ts:39` | |
| `adapter:SupabaseAuthAdapter` | adapter | `packages/infrastructure/src/auth/supabase-auth.adapter.ts:27` | `verifyToken` :53, `createUser` :105, `deleteUser` :131 |
| `repo:DrizzleUserRepository` | repository | `packages/infrastructure/src/database/repositories/drizzle-user.repository.ts:27` | `updateProfile` :58 |

## Arestas

- `web:LoginPage` → `web:useAuth` (uses)
- `web:MobileLoginPage` → `web:useAuth` (uses)
- `web:ProtectedRoute` → `web:useAuth` (uses)
- `web:ProtectedRoute` → `web:NotificationAlerts` (renders)
- `web:ProtectedRoute` → `web:LeadOfferPrompt` (renders)
- `web:useAuth` → `web:supabase` (uses)
- `web:useChangePassword` → `web:supabase` (uses)
- `web:api-client` → `web:supabase` (uses)
- `web:useCurrentUser` → `web:api-client` (calls)
- `web:useCurrentUser` → `route:GET /auth/me` (http)
- `web:useCurrentUser` → `route:PATCH /auth/me` (http)
- `web:useCurrentUser` → `route:POST /auth/me/avatar` (http)
- `web:useCurrentUser` → `route:DELETE /auth/me/avatar` (http)
- `web:useActiveOrganization` → `route:GET /auth/memberships` (http)
- `web:NotificacoesView` → `web:useCurrentUser` (uses)
- `web:PerfilPage` → `web:AvatarCropDialog` (renders)
- `route:GET /auth/me` → `mw:auth` (requires)
- `route:GET /auth/me` → `port:IUserRepository` (calls)
- `route:PATCH /auth/me` → `port:IUserRepository` (calls)
- `route:POST /auth/me/avatar` → `port:IStorageProvider` (calls)
- `route:DELETE /auth/me/avatar` → `port:IStorageProvider` (calls)
- `route:GET /auth/memberships` → `port:IMembershipRepository` (calls)
- `route:GET /auth/memberships` → `lib:membership-context.ts` (uses)
- `route:POST /auth/logout` → `port:IAuthProvider` (calls)
- `mw:auth` → `port:IAuthProvider` (depends)
- `adapter:SupabaseAuthAdapter` → `port:IAuthProvider` (implements)
- `repo:DrizzleUserRepository` → `port:IUserRepository` (implements)
- `repo:DrizzleUserRepository` → `table:users` (writes)

## Permissões

- `/auth/*` exige só `authMiddleware`. A exceção é `/auth/context`, que também passa pelo tenant.
- `GET /auth/memberships` amplia a lista para todas as orgs quando o usuário é Super Admin ou membro de Master.

## Eventos

- **Logout web**: limpa todo o cache do React Query.
- **Sair no PWA** (`MobileProfilePage`): cancela a inscrição de push, faz o signOut e esquece a org ativa.
- **Troca de senha**: derruba as outras sessões.
- **Avatar novo**: apaga os antigos do Storage.

## Para mudar X, toque em…

- **Onde o token fica** → `apps/web/src/lib/supabase.ts`.
- **Header global novo** → `apps/web/src/lib/api-client.ts` + `tenant.middleware.ts` na API.
- **Campo de perfil**, nesta ordem:
  1. zod do `PATCH /auth/me` (`auth.route.ts:112`);
  2. `UpdateProfileInput` (`ports/user.repository.ts`);
  3. `drizzle-user.repository.ts`;
  4. `schema/users.ts`;
  5. `useCurrentUser.ts`.
- **Logout no servidor** → chamar `POST /auth/logout` em `useAuth.ts`.
