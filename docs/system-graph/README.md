# Mapa do sistema — SyloCRM

Este mapa liga cada funcionalidade às peças de código que ela usa, para que um agente ou dev saiba **o que tocar** numa alteração. Tudo aqui foi extraído do código commitado; cada `caminho:linha` é conferido pelo `build_graph.py`.

## Como usar

1. Ache o domínio na tabela abaixo e abra o arquivo dele.
2. O arquivo traz sete seções:
   - **diagrama Mermaid** da cadeia `tela web/PWA → hook → cliente API (apps/web/src/lib) → rota Fastify → use case (packages/application) → port → repositório (packages/infrastructure) → tabela`;
   - **Nós**: id, tipo e `caminho:linha` de cada peça;
   - **Arestas**: quem chama quem;
   - **Permissões**;
   - **Eventos**: notificações, activity log e workers;
   - **Para mudar X, toque em…**, com receitas curtas.
3. Para saber o que é afetado ao mudar uma peça, consulte o [`graph.json`](graph.json). Procure o `id` dela e siga as arestas de entrada, que dizem quem depende dela.

## Domínios

| Domínio | Arquivo | Telas |
|---|---|---|
| Leads, propostas, fila de distribuição | [leads.md](leads.md) | `/app/comercial`, `/m/leads`, `/p/:token` |
| Funis, kanban e checklist de funil | [funis-kanban.md](funis-kanban.md) | `/app/comercial`, Config → Funis |
| Ficha de adesão e documentos | [adesao.md](adesao.md) | aba Adesão, `/m/leads/:id/adesao` |
| Pós-venda e ADM (backoffice) | [pos-venda.md](pos-venda.md) | `/app/adm`, `/app/pos-venda` |
| Tarefas e fila de setor | [tarefas.md](tarefas.md) | `/app/tarefas`, `/m/tarefas` |
| Chat interno | [chat.md](chat.md) | `/app/chat`, `/m/chat` |
| Comissões | [comissoes.md](comissoes.md) | `/app/comissoes`, `/m/comissoes` |
| Dashboard, ranking, metas, XP, activity log | [dashboard-ranking-metas.md](dashboard-ranking-metas.md) | `/app/home`, `/app/ranking`, `/app/metas`, `/app/perfil`, `/m` |
| Notificações e Web Push | [notificacoes-push.md](notificacoes-push.md) | sininho, `/m/avisos` |
| Equipe, organização, permissões, Super Admin | [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md) | `/app/config`, `/app/admin` |
| Autenticação e perfil | [auth.md](auth.md) | `/login`, `/app/perfil` |
| PWA (casca `/m`) | [pwa.md](pwa.md) | `/m/*` |
| Webhook de leads, API keys, e-mail da ficha (Resend) | [integracoes-webhooks-email.md](integracoes-webhooks-email.md) | Config → Integrações, aba Adesão |
| Workers (jobs em background) | [workers.md](workers.md) | — |
| Ajuda (manual de uso por papel) | [ajuda.md](ajuda.md) | `/app/ajuda` |

## Visão geral

```mermaid
flowchart TB
  subgraph WEB["apps/web (React + Vite)"]
    R["router/index.tsx<br/>/app/* · /m/* · /p/:token · /login"]
    P["pages/* · pages/mobile/*"]
    H["hooks/* (TanStack Query)"]
    L["lib/*-api.ts"]
    AC["lib/api-client.ts<br/>Bearer + X-Organization-Id"]
    SW["public/sw.js"]
    R --> P --> H --> L --> AC
  end
  SB[(Supabase Auth)]
  subgraph API["apps/api (Fastify)"]
    APP["app.ts: registra rotas + deps"]
    MW["auth → tenant → requirePermission"]
    RT["routes/*.route.ts"]
    WK["workers/* (setInterval)"]
    MAIN["main.ts: instancia repositórios e workers"]
    MAIN --> APP --> RT
    MAIN --> WK
    RT --> MW
  end
  subgraph APPL["packages/application"]
    UC["use cases por domínio"]
    PT["ports/*.repository.ts"]
    UC --> PT
  end
  subgraph DOM["packages/domain"]
    D["Permission · Role · DataScope · MemberTier · MemberSector"]
  end
  subgraph INF["packages/infrastructure"]
    RP["database/repositories/drizzle-*"]
    SC["database/schema/* + migrations"]
    AD["auth · storage · push · mail (Resend)"]
    RP --> SC
  end
  DB[(Postgres / Supabase)]
  EXT["Resend · Web Push · sistemas externos (webhook)"]
  P -.login.-> SB
  AC -->|HTTP| RT
  RT --> UC
  WK --> UC
  UC --> D
  RP -.implements.-> PT
  AD -.implements.-> PT
  SC --> DB
  AD --> EXT
  AD --> SB
  WK -->|push| SW
```

**Como os domínios se ligam**
- **Leads**:
  - o **Ganho** no Comercial copia o lead para o **ADM**, e o Ganho no ADM o leva ao **Pós-venda** ([funis-kanban.md](funis-kanban.md));
  - o Ganho também cria as **comissões** ([comissoes.md](comissoes.md)).
- **Ficha de adesão** ([adesao.md](adesao.md)): alimenta as comissões (% por cota), o pós-venda (dia de vencimento) e o e-mail para a administradora, enviado pelo CRM via Resend.
- **Use cases**:
  - gravam no `activity_log`, que alimenta histórico, streak, XP, conquistas e ranking ([dashboard-ranking-metas.md](dashboard-ranking-metas.md));
  - criam linhas em `notifications`, que vão para o sininho e para o push ([notificacoes-push.md](notificacoes-push.md)).
- **Tarefas**: nascem por três caminhos, todos descritos em [tarefas.md](tarefas.md):
  - pela tela;
  - pelo chat;
  - pelo worker do pós-venda.
- **Autorização**: segue o mesmo caminho em toda rota ([equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)).

## Peças transversais

| Peça | Onde |
|---|---|
| DI (repositórios, adapters, workers) | `apps/api/src/main.ts` |
| Registro de rotas e deps (com no-ops para teste) | `apps/api/src/app.ts` |
| Cliente HTTP do web | `apps/web/src/lib/api-client.ts` |
| Rotas do web e PWA | `apps/web/src/router/index.tsx` |
| Layout web (menu por permissão) | `apps/web/src/components/layout/AppLayout.tsx` |
| Layout PWA (abas por perfil) | `apps/web/src/pages/mobile/MobileLayout.tsx` |
| Exports do application / infrastructure | `packages/application/src/index.ts`, `packages/infrastructure/src/index.ts` |
| Schema e migrações | `packages/infrastructure/src/database/schema/`, `…/migrations/` |
| Patentes (cores/rótulos) | `packages/ui/src/components/tier-badge/tiers.ts` |

### Nós transversais

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:AppRouter` | lib | `apps/web/src/router/index.tsx:108` | todas as rotas `/app`, `/m`, `/p`, `/login` |
| `web:AppLayout` | component | `apps/web/src/components/layout/AppLayout.tsx:337` | menu `NAV_ITEMS` (:313), filtrado por permissão (:503) |
| `lib:app.ts` | lib | `apps/api/src/app.ts:359` | `buildApp`: registra as rotas e injeta as deps |

- `web:AppRouter` → `web:AppLayout` (renders)
- `web:AppRouter` → `web:MobileLayout` (renders)
- `web:AppRouter` → `web:ProtectedRoute` (renders)
- `web:AppLayout` → `web:NotificationBell` (renders)
- `web:AppLayout` → `web:useChatUnread` (uses)
- `lib:main.ts` → `lib:app.ts` (calls)

## Convenções do grafo

**`graph.json`** tem o formato `{nodes:[{id,kind,path,line,domain}], edges:[{from,to,kind}]}`. Cada nó é declarado em **um** domínio, o seu dono; os outros arquivos só o citam nas arestas.

**Ids**

| Prefixo | O que é |
|---|---|
| `web:<Nome>` | página, componente, hook ou lib do front |
| `route:<MÉTODO> <path>` | rota da API |
| `uc:<Classe>` | use case |
| `domain:<regra>` | regra de domínio |
| `port:<Interface>` | port |
| `repo:<Classe>` | repositório |
| `adapter:<Classe>` | adapter |
| `table:<nome_sql>` | tabela |
| `worker:<arquivo>` | worker |
| `perm:<PERMISSAO>` | permissão |
| `mw:<middleware>` | middleware |
| `lib:<arquivo>` | lib da API |

**Kinds de aresta:** `renders`, `uses`, `calls`, `http`, `executes`, `depends`, `implements`, `reads`, `writes`, `requires`, `emits`, `triggers`, `registers`.

## Como atualizar

1. Edite as tabelas **Nós** e **Arestas** do domínio, seguindo o formato `` | `id` | kind | `caminho:linha` | nota | `` e `` - `a` → `b` (kind) ``.
2. Rode `python3 docs/system-graph/build_graph.py`. Ele valida se cada arquivo e linha existem e se o nome do nó aparece a ±1 linha.
3. Gere o JSON com `python3 docs/system-graph/build_graph.py --write`.

Linhas citadas dentro de notas e receitas **não** são validadas pelo script. Ao mexer num arquivo, confira as referências a ele com `grep`.

## Pendências conhecidas (do código, não do mapa)

- **`MetasPage` (`/app/metas`)**: ainda é mock e não chama a API.
- **`GET /auth/context` e `POST /auth/logout`**: existem na API, mas o web não os chama.
- **`ConfigPage`**: decide algumas visões pelo **Role** em vez de Permission (ver [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)).
