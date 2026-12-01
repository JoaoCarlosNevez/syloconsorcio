# Ajuda (manual de uso)

A rota `/app/ajuda` mostra o manual de uso **filtrado pelo papel e pelas permissões** da membership ativa, com busca. É só front: o manual não usa endpoint próprio e o conteúdo é estático, em `help-content.ts`.

**Regra do conteúdo.** Cada trecho declara o seu público em `audience`, por permissão e/ou papel. Ao mudar o que um papel pode fazer (ver [equipe-organizacao-permissoes.md](equipe-organizacao-permissoes.md)), revise o manual.

```mermaid
flowchart LR
  R["router /app/ajuda"] --> AP[AjudaPage] --> UHM[useHelpManual]
  UHM --> UAO[useActiveOrganization] & UCU[useCurrentUser]
  UHM --> HF[help-filter: viewerFromMembership → filterManual → searchManual]
  HF --> HC[help-content HELP_MANUAL]
  AP --> HI[HelpIcon]
```

## Nós

| id | kind | caminho:linha | nota |
|---|---|---|---|
| `web:AjudaPage` | page | `apps/web/src/pages/ajuda/AjudaPage.tsx:156` | `/app/ajuda` |
| `web:useHelpManual` | hook | `apps/web/src/pages/ajuda/useHelpManual.ts:34` | monta o viewer e aplica filtro + busca |
| `web:help-filter` | lib | `apps/web/src/pages/ajuda/help-filter.ts:90` | `canSee` :44, `filterManual` :90, `searchManual` :139 |
| `web:help-content` | lib | `apps/web/src/pages/ajuda/help-content.ts:32` | `HELP_MANUAL`; públicos reutilizados no topo |
| `web:help-types` | lib | `apps/web/src/pages/ajuda/help-types.ts:13` | `HELP_PERMISSIONS`, `HelpAudience` :64 |
| `web:HelpIcon` | component | `apps/web/src/pages/ajuda/HelpIcon.tsx:114` | ícones SVG inline |

## Arestas

- `web:AjudaPage` → `web:useHelpManual` (uses)
- `web:AjudaPage` → `web:HelpIcon` (renders)
- `web:useHelpManual` → `web:useActiveOrganization` (uses)
- `web:useHelpManual` → `web:useCurrentUser` (uses)
- `web:useHelpManual` → `web:help-filter` (uses)
- `web:help-filter` → `web:help-content` (reads)
- `web:help-content` → `web:help-types` (uses)

## Permissões

- O manual não tem checagem no servidor: o filtro é só de exibição.
- Os públicos usam as strings de permissão de `packages/domain/src/auth/permission.ts`. Elas estão espelhadas em `HELP_PERMISSIONS`; ao criar uma permissão nova, inclua-a lá também.

## Para mudar X, toque em…

- **Texto/seções do manual**: `help-content.ts`. Use `audience` para restringir o público.
- **Regra de quem vê o quê**: `help-filter.ts` (`canSee`).
- **Busca**: `help-filter.ts` (`normalizeSearch`, `searchManual`).
- **Visual**: `AjudaPage.tsx` + `AjudaPage.module.css`.
