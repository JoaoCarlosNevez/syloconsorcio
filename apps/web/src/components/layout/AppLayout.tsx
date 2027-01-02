// AppLayout — layout autenticado com sidebar branca.
// Sidebar: logo, seletor de empresa, nav, status, sair, perfil.

import { Dropdown, OrganizationAvatar, TIER_COLORS, TIER_LABELS } from '@sylocrm/ui'
import type { DropdownEntry, Tier } from '@sylocrm/ui'
import { type ReactNode, useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useChatUnread } from '../../hooks/useChat'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useFunnelsQuery } from '../../hooks/useFunnels'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { BASE_PLAN_HOME, isBasePlan, isPathOnBasePlan } from '../../lib/base-plan'
import { applyBrandColor } from '../../lib/brand-theme'
import { canManageNetworkCommissions, showsCommissionsTab } from '../../lib/commissions-api'
import { applyDocumentBranding, documentBrandingFor } from '../../lib/document-branding'
import { isNetworkOrganization, networkLevelName, ofNetworkLevel } from '../../lib/network-level'
import { isPathBlockedForRole, roleBlockedRedirect } from '../../lib/role-access'
import { visibleTier } from '../../lib/tier-art'
import { NewYearGreeting } from '../greeting/NewYearGreeting'
import { NotificationBell } from '../notifications/NotificationBell'
import styles from './AppLayout.module.css'

function deriveDisplayName(email: string | undefined): string {
  if (!email) return 'Usuário'
  const prefix = email.split('@')[0] ?? ''
  return prefix.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

// ── Ícones ────────────────────────────────────────────────────────────────────

function InicioIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}
function KanbanIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}
function TarefasIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <path d="m9 16 2 2 4-4" />
    </svg>
  )
}
function AdmIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3v6h6" />
      <path d="m9 15 2 2 4-4" />
    </svg>
  )
}
function PosVendaIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
    </svg>
  )
}
function ChatIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      <path d="M8 9h8" />
      <path d="M8 13h5" />
    </svg>
  )
}
function ComissoesIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </svg>
  )
}
function RankingIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M17 5h3v2a3 3 0 0 1-3 3" />
      <path d="M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
  )
}
function ConfigIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}
function AdminIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  )
}
function AjudaIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
      <line x1="4.93" y1="4.93" x2="9.17" y2="9.17" />
      <line x1="14.83" y1="14.83" x2="19.07" y2="19.07" />
      <line x1="14.83" y1="9.17" x2="19.07" y2="4.93" />
      <line x1="4.93" y1="19.07" x2="9.17" y2="14.83" />
    </svg>
  )
}
function ChevronUpDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m7 15 5 5 5-5" />
      <path d="m7 9 5-5 5 5" />
    </svg>
  )
}
function ChevronDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
function SairIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

// ── Dados fixos ────────────────────────────────────────────────────────────────

// Paleta da patente injetada como CSS custom properties no sidebar.
// O menu (--nav-*) usa a cor secundária White Label quando a organização
// ativa tem uma; senão, a da patente.
const ROLE_LABEL: Record<'ADMIN' | 'MANAGER' | 'BACKOFFICE' | 'SELLER', string> = {
  ADMIN: 'Dono',
  MANAGER: 'Supervisor',
  BACKOFFICE: 'Administrativo',
  SELLER: 'Vendedor',
}

// Enquanto as memberships carregam (ou pra quem não tem patente) não há patente — o CSS cai nos fallbacks.
function tierPaletteVars(tier: Tier | null): Record<string, string> {
  if (!tier) return {}
  const { accent } = TIER_COLORS[tier]
  return {
    '--tier-accent': accent,
    '--tier-subtle': `color-mix(in srgb, ${accent} 10%, transparent)`,
    '--tier-muted': `color-mix(in srgb, ${accent} 6%, transparent)`,
  }
}

// Itens de navegação principal. Configurações aparece pra todos, mas o
// Vendedor só enxerga "Minha Conta" lá dentro (ver ConfigPage). A Fila de
// Leads fica em Configurações, não no menu. `requiresPlatformAdmin`
// restringe o item a quem tem `isPlatformAdmin` (super admin da plataforma) —
// Administração é uma tela de operação da Sylo, não do ADMIN/MANAGER da organização.
// `permission` esconde o item de quem não tem a permissão na organização ativa
// (ex: o Master não opera leads nem tarefas — só acompanha a rede pelo início).
const NAV_ITEMS = [
  { label: 'Início', path: '/app/home', icon: InicioIcon },
  // Administrativo do Master: os funis de todas as Representações da rede.
  {
    label: 'Comercial',
    path: '/app/rede/comercial',
    icon: KanbanIcon,
    permission: 'network.backoffice',
  },
  { label: 'ADM', path: '/app/rede/adm', icon: AdmIcon, permission: 'network.backoffice' },
  {
    label: 'Pós-venda',
    path: '/app/rede/pos-venda',
    icon: PosVendaIcon,
    permission: 'network.backoffice',
  },
  { label: 'Comercial', path: '/app/comercial', icon: KanbanIcon, permission: 'lead.read' },
  { label: 'ADM', path: '/app/adm', icon: AdmIcon, permission: 'lead.read' },
  { label: 'Pós-venda', path: '/app/pos-venda', icon: PosVendaIcon, permission: 'lead.read' },
  { label: 'Tarefas', path: '/app/tarefas', icon: TarefasIcon, permission: 'task.read' },
  { label: 'Chat', path: '/app/chat', icon: ChatIcon, permission: 'task.read' },
  // Comissões de cada um (o Dono e o Supervisor também veem a equipe). O
  // Administrativo, o Master e a Diretoria não têm: ver showsCommissionsTab.
  { label: 'Minhas comissões', path: '/app/comissoes', icon: ComissoesIcon },
  // Ranking/corrida aberto a qualquer papel (a API não restringe por papel).
  { label: 'Ranking', path: '/app/ranking', icon: RankingIcon },
  { label: 'Configurações', path: '/app/config', icon: ConfigIcon },
  { label: 'Administração', path: '/app/admin', icon: AdminIcon, requiresPlatformAdmin: true },
  { label: 'Ajuda', path: '/app/ajuda', icon: AjudaIcon },
] as const

// ── AppLayout ─────────────────────────────────────────────────────────────────

interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const { data: currentUser } = useCurrentUser()
  const {
    membership,
    memberships,
    isLoading: membershipsLoading,
    setActiveOrganizationId,
  } = useActiveOrganization()
  const brandColor = membership?.organizationSecondaryColor ?? null
  const chatUnread = useChatUnread(membership?.organizationId ?? null).data?.count ?? 0
  const whiteLabelLogoUrl = membership?.organizationIconUrl ?? null
  // ADM e Pós-venda: o Dono pode renomear e desligar (Configurações → Funis).
  const { data: funnelsData } = useFunnelsQuery(membership?.organizationId ?? null)
  const systemTab = (path: string) => {
    const kind = path === '/app/adm' ? 'BACKOFFICE' : path === '/app/pos-venda' ? 'POST_SALE' : null
    return kind ? funnelsData?.funnels.find((funnel) => funnel.kind === kind) : undefined
  }

  // Plano base: fora das telas do plano, vai pro ADM.
  const basePlan = isBasePlan(membership)
  useEffect(() => {
    if (basePlan && !isPathOnBasePlan(location.pathname)) {
      navigate(BASE_PLAN_HOME, { replace: true })
    } else if (isPathBlockedForRole(membership, location.pathname)) {
      // Administrativo: fora de Comercial, Ranking e Comissões.
      navigate(roleBlockedRedirect(membership), { replace: true })
    }
  }, [basePlan, membership, location.pathname, navigate])

  // Nome e ícone da aba seguem a instância (White Label) — ver document-branding.ts.
  useEffect(() => {
    applyDocumentBranding(documentBrandingFor(membership))
  }, [membership])

  // Cor White Label da organização ativa. Layout effect (e não useEffect) pra
  // que a troca de página — que desmonta e remonta o AppLayout — não pisque
  // o âmbar padrão entre uma e outra.
  useLayoutEffect(() => {
    applyBrandColor(brandColor)
    return () => applyBrandColor(null)
  }, [brandColor])

  const displayName =
    currentUser?.name ??
    (user?.user_metadata?.full_name as string | undefined) ??
    deriveDisplayName(user?.email)
  // O Dono não tem patente — pra ele o cartão mostra o papel.
  // No Master e na Diretoria não há patente: o cartão mostra o papel na rede.
  const tier =
    membership && !isNetworkOrganization(membership.organizationType)
      ? visibleTier(membership)
      : null

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  const organizationSwitcherItems: DropdownEntry[] = memberships
    .filter((m) => m.organizationId !== membership?.organizationId)
    .map((m) => ({
      key: m.organizationId,
      label: m.organizationName,
      icon: (
        <OrganizationAvatar
          id={m.organizationId}
          name={m.organizationName}
          iconUrl={m.organizationIconUrl}
          size={20}
          className={styles.companyMenuIcon}
        />
      ),
      onSelect: () => setActiveOrganizationId(m.organizationId),
    }))

  function navTo(path: string) {
    return (e: React.MouseEvent) => {
      e.preventDefault()
      navigate(path)
    }
  }

  // Sem nenhuma organização ativa (a única foi arquivada ou a pessoa foi
  // removida): explica em vez de abrir o CRM vazio. Super Admin segue normal.
  if (
    !membershipsLoading &&
    memberships.length === 0 &&
    currentUser &&
    !currentUser.isPlatformAdmin
  ) {
    return (
      <div className={styles.noOrganization}>
        <div className={styles.noOrganizationCard}>
          <h1 className={styles.noOrganizationTitle}>Sem acesso no momento</h1>
          <p className={styles.noOrganizationText}>
            Sua conta não está ligada a nenhuma empresa ativa no SyloCRM. Se isso não era esperado,
            fale com o responsável pela sua empresa ou com o suporte.
          </p>
          <button type="button" className={styles.noOrganizationButton} onClick={handleSignOut}>
            Sair
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.layout}>
      <NewYearGreeting />
      {/* ── Sidebar ──────────────────────────────────────────────────────── */}
      <aside
        className={styles.sidebar}
        style={
          {
            ...tierPaletteVars(tier),
            ...(brandColor
              ? {
                  '--nav-accent': 'var(--color-accent)',
                  '--nav-text': 'var(--color-accent-text)',
                  '--nav-subtle': 'color-mix(in srgb, var(--color-accent) 12%, transparent)',
                  '--nav-muted': 'color-mix(in srgb, var(--color-accent) 6%, transparent)',
                }
              : tier
                ? {
                    '--nav-accent': 'var(--tier-accent)',
                    '--nav-text': 'var(--tier-accent)',
                    '--nav-subtle': 'var(--tier-subtle)',
                    '--nav-muted': 'var(--tier-muted)',
                  }
                : {}),
          } as React.CSSProperties
        }
      >
        {/* Logo */}
        <div
          className={whiteLabelLogoUrl ? `${styles.logo} ${styles.logoWhiteLabel}` : styles.logo}
        >
          {whiteLabelLogoUrl ? (
            <img
              src={whiteLabelLogoUrl}
              alt={membership?.organizationName ?? ''}
              className={styles.logoImgWhiteLabel}
            />
          ) : (
            <img src="/sylo-logo.png" alt="Sylo CRM" className={styles.logoImg} />
          )}
        </div>

        {/* Seletor de empresa — troca entre as organizações do usuário */}
        <div className={styles.companySwitcherSlot}>
          <Dropdown
            items={organizationSwitcherItems}
            trigger={
              <button type="button" className={styles.companySelector} aria-label="Trocar empresa">
                <div className={styles.companySelectorLeft}>
                  <div className={styles.companyIconWrap}>
                    {membership && (
                      <OrganizationAvatar
                        id={membership.organizationId}
                        name={membership.organizationName}
                        iconUrl={membership.organizationIconUrl}
                        size={26}
                      />
                    )}
                  </div>
                  <span className={styles.companyName}>
                    {membership?.organizationName ?? 'Carregando…'}
                  </span>
                </div>
                <span className={styles.companyCaret}>
                  <ChevronUpDownIcon />
                </span>
              </button>
            }
          />
        </div>

        {/* Navegação */}
        <nav className={styles.nav} aria-label="Navegação principal">
          {/* Enquanto a organização carrega, esqueleto: o menu depende do
              papel (o ADM do Master só tem 3 itens) e mostrar tudo antes
              piscava itens que ele não tem. */}
          {!membership &&
            [0, 1, 2, 3, 4, 5].map((index) => (
              <span key={index} className={styles.navSkeleton} aria-hidden="true" />
            ))}
          {NAV_ITEMS.filter(
            (item) =>
              Boolean(membership) &&
              (!('requiresPlatformAdmin' in item) || currentUser?.isPlatformAdmin === true) &&
              (!('permission' in item) ||
                !membership ||
                membership.permissions.includes(item.permission)) &&
              (item.path !== '/app/comissoes' || showsCommissionsTab(membership)) &&
              // Master e Diretoria não têm ranking próprio (a tela fica vazia):
              // o ranking da rede está no Início.
              (item.path !== '/app/ranking' ||
                !isNetworkOrganization(membership?.organizationType)) &&
              (!basePlan || isPathOnBasePlan(item.path)) &&
              !isPathBlockedForRole(membership, item.path) &&
              systemTab(item.path)?.isActive !== false,
          ).map(({ label: baseLabel, path, icon: Icon }) => {
            const label =
              path === '/app/comissoes' && canManageNetworkCommissions(membership)
                ? 'Comissões'
                : (systemTab(path)?.name ?? baseLabel)
            const active =
              location.pathname === path ||
              location.pathname.startsWith(`${path}/`) ||
              // Endereço antigo da aba Comercial.
              (path === '/app/comercial' && location.pathname === '/app/kanban') ||
              // Endereço antigo do ADM da rede (notificações).
              (path === '/app/rede/adm' && location.pathname === '/app/adm-rede')
            return (
              <a
                key={path}
                href={path}
                className={[styles.navItem, active ? styles.active : ''].filter(Boolean).join(' ')}
                onClick={navTo(path)}
                aria-current={active ? 'page' : undefined}
              >
                <span style={{ width: 18, height: 18, flexShrink: 0 }}>
                  <Icon />
                </span>
                {label}
                {path === '/app/chat' && chatUnread > 0 && (
                  <span
                    className={styles.navBadge}
                    aria-label={`${chatUnread} conversas não lidas`}
                  >
                    {chatUnread > 99 ? '99+' : chatUnread}
                  </span>
                )}
              </a>
            )
          })}
        </nav>

        {/* Rodapé da sidebar */}
        <div className={styles.sidebarBottom}>
          {/* Status vendedor */}
          <div className={styles.vendedorOnline}>
            <span className={styles.vendedorDot} aria-hidden="true" />
            <span>Vendedor Online</span>
            <span className={styles.vendedorSla}>99.8% SLA</span>
          </div>

          {/* Sair + sininho de notificações */}
          <div className={styles.sidebarActions}>
            <button type="button" className={styles.logoutButton} onClick={handleSignOut}>
              <SairIcon />
              <span>Sair</span>
            </button>
            <NotificationBell triggerClassName={styles.sidebarBellBtn} placement="beside" />
          </div>

          {/* Perfil */}
          <button
            type="button"
            className={styles.userCard}
            onClick={() => navigate('/app/perfil')}
            aria-label="Perfil do usuário"
          >
            <div
              className={styles.userCardAvatarWrap}
              style={{ borderColor: tier ? TIER_COLORS[tier].accent : 'transparent' }}
            >
              <img
                src={currentUser?.avatarUrl ?? '/default-avatar.svg'}
                alt={displayName}
                className={styles.userCardAvatar}
              />
            </div>
            <div className={styles.userCardInfo}>
              <p className={styles.userCardName}>{displayName}</p>
              <p className={styles.userCardTier}>
                {tier
                  ? TIER_LABELS[tier]
                  : membership
                    ? isNetworkOrganization(membership.organizationType)
                      ? membership.role === 'BACKOFFICE'
                        ? `ADM ${ofNetworkLevel(membership.organizationType)}`
                        : networkLevelName(membership.organizationType)
                      : ROLE_LABEL[membership.role]
                    : ''}
              </p>
            </div>
            <ChevronDownIcon />
          </button>
        </div>
      </aside>

      {/* ── Conteúdo principal ───────────────────────────────────────────── */}
      <main className={styles.main}>{children}</main>
    </div>
  )
}
