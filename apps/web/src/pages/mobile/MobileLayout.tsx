// MobileLayout — casca do app do celular (/m): pede login (MobileLoginPage,
// no lugar da tela — a URL não muda, então o link do push continua valendo),
// troca pra organização que veio no link do push (?org=), registra o service
// worker e mostra a barra de abas.
//
// Fica fora do ProtectedRoute do /app: o celular não monta o AppLayout, o
// prompt de oferta nem o som do sininho do desktop — aqui o aviso é o push.

import { type ReactNode, useEffect, useLayoutEffect } from 'react'
import { NavLink, Navigate, Outlet, useSearchParams } from 'react-router-dom'
import { NewYearGreeting } from '../../components/greeting/NewYearGreeting'
import { useAppBadge } from '../../hooks/useAppBadge'
import { useAuth } from '../../hooks/useAuth'
import { useChatUnread } from '../../hooks/useChat'
import { useMobileColorScheme } from '../../hooks/useMobileColorScheme'
import { useMobileProfile } from '../../hooks/useMobileProfile'
import { useNotificationsQuery } from '../../hooks/useNotifications'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { API_URL } from '../../lib/api-client'
import { BASE_PLAN_HOME, isBasePlan } from '../../lib/base-plan'
import { applyBrandColor } from '../../lib/brand-theme'
import { applyDocumentBranding, documentBrandingFor } from '../../lib/document-branding'
import { type MobileProfile, type MobileTabKey, mobileTabs } from '../../lib/mobile-profile'
import { type ColorScheme, applyPwaBranding, pwaBrandingFor } from '../../lib/pwa-branding'
import { registerServiceWorker } from '../../lib/web-push'
import styles from './Mobile.module.css'
import { MobileLoginPage } from './MobileLoginPage'
import {
  ChartIcon,
  ChatIcon,
  CheckSquareIcon,
  CoinIcon,
  ColumnsIcon,
  HomeIcon,
  NetworkIcon,
  UserIcon,
  UsersIcon,
} from './icons'

function tabIcon(key: MobileTabKey, profile: MobileProfile): ReactNode {
  if (key === 'leads') return profile === 'adm' ? <ColumnsIcon /> : <UsersIcon />
  if (key === 'tarefas') return <CheckSquareIcon />
  if (key === 'comissoes') return <CoinIcon />
  if (key === 'chat') return <ChatIcon />
  if (key === 'perfil') return <UserIcon />
  if (profile === 'master') return <NetworkIcon />
  if (profile === 'gestao') return <ChartIcon />
  return <HomeIcon />
}

function TabBar() {
  const { organizationId } = useActiveOrganization()
  const { profile } = useMobileProfile()
  const { data } = useNotificationsQuery(organizationId)
  const unread = data?.unreadCount ?? 0
  const chatUnreadQuery = useChatUnread(organizationId)
  const chatUnread = chatUnreadQuery.data?.count ?? 0
  // Só mexe no selo depois de saber os dois números, pra não apagá-lo à toa.
  useAppBadge(unread + chatUnread, data !== undefined && chatUnreadQuery.data !== undefined)
  const tabs = mobileTabs(profile)
  // Seis abas não cabem em colunas iguais no celular estreito: cada uma segue o rótulo.
  const dense = tabs.length >= 6
  return (
    <nav
      className={dense ? `${styles.tabbar} ${styles.tabbarDense}` : styles.tabbar}
      aria-label="Navegação"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, ${dense ? 'auto' : '1fr'})` }}
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.to}
          end={tab.key === 'inicio'}
          className={({ isActive }) =>
            isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab
          }
        >
          {tabIcon(tab.key, profile)}
          {tab.label}
          {/* Os não lidos dos Avisos (o sino fica no início). */}
          {tab.key === 'inicio' && unread > 0 && (
            <span className={styles.tabDot} aria-label={`${unread} avisos não lidos`}>
              {unread > 99 ? '99+' : unread}
            </span>
          )}
          {tab.key === 'chat' && chatUnread > 0 && (
            <span className={styles.tabDot}>{chatUnread > 99 ? '99+' : chatUnread}</span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** ?org=<id> (link do push) vira a organização ativa e sai da URL. */
function useOrganizationFromLink() {
  const [params, setParams] = useSearchParams()
  const { memberships, setActiveOrganizationId } = useActiveOrganization()
  const org = params.get('org')
  useEffect(() => {
    if (!org || memberships.length === 0) return
    if (memberships.some((m) => m.organizationId === org)) setActiveOrganizationId(org)
    const next = new URLSearchParams(params)
    next.delete('org')
    setParams(next, { replace: true })
  }, [org, memberships, params, setActiveOrganizationId, setParams])
}

export function MobileLayout() {
  const { isSignedIn, isLoading } = useAuth()
  const scheme = useMobileColorScheme()

  // Sem login ainda não há organização: cor da barra padrão do tema.
  useEffect(() => {
    if (!isSignedIn) applyPwaBranding(pwaBrandingFor(null, window.location.origin, API_URL, scheme))
  }, [isSignedIn, scheme])

  useEffect(() => {
    registerServiceWorker().catch((error: unknown) => {
      console.error('[pwa] service worker não registrou', error)
    })
  }, [])

  if (isLoading) return <div className={styles.shell} data-theme={scheme} />
  if (!isSignedIn) {
    return (
      <div className={styles.shell} data-theme={scheme}>
        <MobileLoginPage />
      </div>
    )
  }
  return <SignedInShell scheme={scheme} />
}

/** Nome, ícone e cor da organização White Label — na aba, no app instalado
 * (manifest/ícone da tela de início) e nos botões em âmbar. */
function useOrganizationBranding(scheme: ColorScheme) {
  const { membership } = useActiveOrganization()
  const brandColor = membership?.organizationSecondaryColor ?? null
  useEffect(() => {
    applyDocumentBranding(documentBrandingFor(membership))
    applyPwaBranding(pwaBrandingFor(membership, window.location.origin, API_URL, scheme))
  }, [membership, scheme])
  useLayoutEffect(() => {
    applyBrandColor(brandColor)
    return () => applyBrandColor(null)
  }, [brandColor])
}

function SignedInShell({ scheme }: { scheme: ColorScheme }) {
  useOrganizationFromLink()
  useOrganizationBranding(scheme)
  const { membership } = useActiveOrganization()
  // Plano base: o app do celular (Comercial) não faz parte — vai pro ADM.
  if (isBasePlan(membership)) return <Navigate to={BASE_PLAN_HOME} replace />
  return (
    // data-theme também aqui: os tokens escuros vencem as cores do White
    // Label, que o brand-theme grava inline no <html>.
    <div className={styles.shell} data-theme={scheme}>
      <Outlet />
      <TabBar />
      <NewYearGreeting />
    </div>
  )
}
