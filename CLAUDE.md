# SyloCRM — Instruções para Agentes de IA

Este arquivo é lido automaticamente pelo Claude Code e qualquer agente compatível.
**Todas as regras aqui definidas são obrigatórias** — nenhum agente deve ignorá-las.

---

## Stack

- **Monorepo**: pnpm 9 + Turborepo 2
- **Frontend**: React 19 + Vite 6 + TypeScript strict + CSS Modules
- **Backend**: Fastify 5 + TypeScript strict
- **ORM**: Drizzle ORM
- **Auth**: Supabase Auth (sessionStorage adapter)
- **Server state**: TanStack Query v5
- **Lint/format**: Biome 1.9
- **Commits**: Conventional Commits em inglês

Ver também: `docs/architecture.md`, `docs/design-system.md`, `docs/decisions/`
Mapa do sistema (funcionalidade → tela, hook, rota, use case, repositório, tabela): `docs/system-graph/README.md`

---

## Workflow — branch por feature, PR pra `dev`, release pra `main`

Dois ambientes separados (detalhes: nota Maestri "Dev × Prod"):
`dev` → dev.sylocrm.com.br + api-dev + banco Supabase de **dev** (dados fictícios);
`main` → app.sylocrm.com.br + api + banco de **produção**.

1. **Toda mudança nasce num branch** a partir da `dev`: `feat/…`, `fix/…`, `docs/…`, `chore/…`
2. **PR do branch pra `dev`** (`gh pr create --base dev`). Merge = vai pro ambiente de dev
   (deploy da api-dev: `bash /root/sylo-deploy-dev.sh` no VPS, se a API mudou)
3. **Release: PR de `dev` pra `main`** quando o dev estiver testado. No merge: migrations em prod
   (`pnpm db:migrate:prod`) e deploy da API de prod (`bash /root/sylo-deploy.sh`)

- Nunca commitar direto na `dev` nem na `main`
- Migration nova roda no dev (`pnpm db:migrate:dev`) junto com o PR; em prod só no release
- Nunca dar push, abrir PR nem fazer merge sem o usuário ter pedido
- Sem squash artificial de histórico — cada commit já deve ser atômico e ter mensagem clara
- Issues continuam opcionais

---

## Padrões de código

### Geral
- TypeScript strict — sem `any`, sem `@ts-ignore`
- Async/await sempre, nunca callbacks
- Variáveis de ambiente via `process.env` / `import.meta.env`, nunca hardcoded
- Erros tratados explicitamente — nunca silenciar um `catch`

### Frontend
- CSS Modules para estilização — sem inline styles exceto valores dinâmicos (ex: gradiente por tier)
- Componentes de UI sem lógica de negócio — lógica em hooks
- Design tokens via `packages/ui/src/tokens/index.css`
- Ícones como componentes SVG inline — sem bibliotecas de ícones externas
- Skeletons em todos os estados de loading

### Commits
- Em inglês, imperativo, Conventional Commits
- `feat:`, `fix:`, `design:`, `chore:`, `docs:`, `test:`
- Referenciar issue quando existir: `feat: add notification bell (#8)`

---

## Design System

Patentes (tiers) do membro, definidas pelo gestor em Configurações → Equipe.
Fonte única de cores/rótulos: `packages/ui/src/components/tier-badge/tiers.ts`.

- Tier 1 — **Bronze**: gradiente `#F2C29B → #9A5424`
- Tier 2 — **Prata**: gradiente `#E5E9F0 → #6B7686`
- Tier 3 — **Ouro**: gradiente `#FFE083 → #C08A00`
- Tier 4 — **Platina**: gradiente `#9ECBFF → #005ECC`
- Tier 5 — **Diamante**: gradiente `#B69EFF → #4B00CC`

Arquivo Figma: `u9GSQPJHgNmTY64fgFXkFT` (SYLOAPP)

---

## Segurança

- `.env` e `.env.local` nunca comitados
- `SUPABASE_SERVICE_KEY` apenas no backend
- Toda rota autenticada usa `authMiddleware`
- Queries sempre parametrizadas via Drizzle — nunca SQL concatenado
