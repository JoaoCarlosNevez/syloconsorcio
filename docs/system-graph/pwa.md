# PWA (`/m`)

Este mapa cobre só a **casca** do app de celular: layout, abas, perfil, service worker, manifest e branding por organização.

O PWA vive no mesmo bundle do web, em `apps/web`. Ele não tem build próprio, e o `vite.config.ts` não usa plugin de PWA. As telas de cada domínio estão nos outros mapas:

| Domínio | Mapa |
|---|---|
| Leads | [leads.md](leads.md) |
| Adesão | [adesao.md](adesao.md) |
| Tarefas | [tarefas.md](tarefas.md) |
| Chat | [chat.md](chat.md) |
| Avisos | [notificacoes-push.md](notificacoes-push.md) |
| Comissões | [comissoes.md](comissoes.md) |
| Home | [dashboard-ranking-metas.md](dashboard-ranking-metas.md) |

| Rota `/m/...` | Tela |
|---|---|
| `/m` | `MobileHomePage` |
| `leads`, `leads/novo`, `leads/:id`, `leads/:id/adesao` | leads e ficha |
| `tarefas` | `MobileTasksPage` |
| `comissoes` | `MobileCommissionsPage` |
| `chat`, `chat/:conversationId` | chat |
| `avisos` | `MobileNotificationsPage` |
| `oferta/:offerId` | `MobileOfferPage` |
| `perfil` | `MobileProfilePage` |

```mermaid
flowchart LR
  R["router /m"] --> ML[MobileLayout]
  ML -->|sem sessão| MLP[MobileLoginPage]
  ML --> TB[TabBar] --> UMP[useMobileProfile] --> MP[mobile-profile: master/gestao/adm/vendedor]
  ML --> SW[registerServiceWorker → public/sw.js]
  ML --> BR[useOrganizationBranding] --> PB[pwa-branding] -->|link manifest / ícone| PR[pwa.route.ts]
  PR --> OR[IOrganizationRepository] --> O[(organizations.branding)]
  BR --> DB[document-branding] & BT[brand-theme]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:MobileLayout` | page | `apps/web/src/pages/mobile/MobileLayout.tsx:101` | registra o SW; sem login → `MobileLoginPage` |
| `web:TabBar` | component | `apps/web/src/pages/mobile/MobileLayout.tsx:48` | abas por perfil; contadores de avisos e chat |
| `web:MobileProfilePage` | page | `apps/web/src/pages/mobile/MobileProfilePage.tsx:56` | `/m/perfil`; meta pessoal, senha, sair |
| `web:useMobileProfile` | hook | `apps/web/src/hooks/useMobileProfile.ts:7` | |
| `web:mobile-profile` | lib | `apps/web/src/lib/mobile-profile.ts:18` | perfil :18, `canAssignLeads` :31, `mobileTabs` :72 |
| `web:mobile` | lib | `apps/web/src/lib/mobile.ts:107` | helpers; `mobileNotificationPath` |
| `web:pwa-branding` | lib | `apps/web/src/lib/pwa-branding.ts:38` | aponta para `/pwa/manifest` e `/pwa/icon` |
| `web:document-branding` | lib | `apps/web/src/lib/document-branding.ts:13` | |
| `web:brand-theme` | lib | `apps/web/src/lib/brand-theme.ts:139` | `applyBrandColor` |
| `web:manifest.webmanifest` | lib | `apps/web/public/manifest.webmanifest` | manifest padrão (`start_url` `/m`) |
| `route:GET /pwa/manifest` | route | `apps/api/src/routes/pwa.route.ts:73` | público, rate limit |
| `route:GET /pwa/icon/:org/:size` | route | `apps/api/src/routes/pwa.route.ts:97` | ícone gerado com sharp, cache de 1 dia |
| `lib:pwa-manifest` | lib | `apps/api/src/lib/pwa-manifest.ts:42` | `buildPwaManifest`; `PWA_ICON_SIZES` :10 |

## Arestas

- `web:MobileLayout` → `web:MobileLoginPage` (renders)
- `web:MobileLayout` → `web:TabBar` (renders)
- `web:MobileLayout` → `web:useAuth` (uses)
- `web:MobileLayout` → `web:web-push` (uses)
- `web:MobileLayout` → `web:pwa-branding` (uses)
- `web:MobileLayout` → `web:document-branding` (uses)
- `web:MobileLayout` → `web:brand-theme` (uses)
- `web:TabBar` → `web:useMobileProfile` (uses)
- `web:TabBar` → `web:useNotificationsQuery` (uses)
- `web:TabBar` → `web:useChatUnread` (uses)
- `web:useMobileProfile` → `web:mobile-profile` (uses)
- `web:useMobileProfile` → `web:useActiveOrganization` (uses)
- `web:MobileHomePage` → `web:mobile-profile` (uses)
- `web:MobileProfilePage` → `web:useSalesGoalsSummaryQuery` (uses)
- `web:MobileProfilePage` → `web:useUpdateMyPersonalGoal` (uses)
- `web:MobileProfilePage` → `web:AvatarCropDialog` (renders)
- `web:MobileProfilePage` → `web:PushCard` (renders)
- `web:pwa-branding` → `route:GET /pwa/manifest` (http)
- `web:pwa-branding` → `route:GET /pwa/icon/:org/:size` (http)
- `route:GET /pwa/manifest` → `lib:pwa-manifest` (uses)
- `route:GET /pwa/manifest` → `port:IOrganizationRepository` (calls)
- `route:GET /pwa/icon/:org/:size` → `port:IOrganizationRepository` (calls)

## Permissões

- `/pwa/*` é público, protegido só por rate limit.
- O perfil do PWA é decidido só no front (`lib/mobile-profile.ts`), a partir das permissões e do papel:

| Condição | Perfil |
|---|---|
| `network.read` | master |
| `reports.read` | gestão |
| papel BACKOFFICE | adm |
| nenhuma das anteriores | vendedor |

- `lead.assign` é usado à parte, em `canAssignLeads`.

## Eventos

- **Service worker** (`public/sw.js`): mostra o push e trata o clique. Nas ofertas, os botões Aceitar/Recusar fazem POST em `/lead-offers/push-response`.
- **Deep link do push**: `?org=` troca a organização ativa (`useOrganizationFromLink` no `MobileLayout`).
- **Branding**: reescreve o `<link rel=manifest>` e o `apple-touch-icon`.

## Para mudar X, toque em…

- **Nova aba**: `mobileTabs` em `lib/mobile-profile.ts`, a rota em `router/index.tsx` e o ícone em `pages/mobile/icons.tsx` / `MobileLayout.tsx`.
- **Manifest por organização**: `apps/api/src/lib/pwa-manifest.ts` e `pwa.route.ts`. O fallback fica em `apps/web/public/manifest.webmanifest`.
- **Comportamento do push/SW**: `apps/web/public/sw.js` e `lib/web-push.ts` (registro). Os headers do SW ficam em `apps/web/vercel.json`.
- **Cor/ícone White Label**: `MobileLayout.tsx` (`useOrganizationBranding`), `lib/brand-theme.ts` e `lib/pwa-branding.ts`.
