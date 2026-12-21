// Router — configuração de rotas do SyloCRM.
//
// Estrutura:
//   /login        → público; redireciona para /app se já autenticado
//   /p/:token     → público; proposta enviada ao cliente por link
//   /app/*        → protegido (requer autenticação via ProtectedRoute)
//   /m/*          → app do celular (PWA); exige login no MobileLayout
//   *             → 404 (redireciona para /login)
//
// Lazy loading: todas as páginas são carregadas sob demanda via React.lazy +
// Suspense, reduzindo o bundle inicial. O fallback é um div vazio — a transição
// é imperceptível em conexões normais e o skeleton da própria página cobre o
// estado de carregamento.

import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'

const LoginPage = lazy(() =>
  import('../pages/login/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const HomePage = lazy(() => import('../pages/home/HomePage').then((m) => ({ default: m.HomePage })))
const MetasPage = lazy(() =>
  import('../pages/metas/MetasPage').then((m) => ({ default: m.MetasPage })),
)
const KanbanPage = lazy(() =>
  import('../pages/kanban/KanbanPage').then((m) => ({ default: m.KanbanPage })),
)
const PerfilPage = lazy(() =>
  import('../pages/perfil/PerfilPage').then((m) => ({ default: m.PerfilPage })),
)
const AdminPage = lazy(() =>
  import('../pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
)
const AdminOrganizationDetailPage = lazy(() =>
  import('../pages/admin/AdminOrganizationDetailPage').then((m) => ({
    default: m.AdminOrganizationDetailPage,
  })),
)
const TarefasPage = lazy(() =>
  import('../pages/tarefas/TarefasPage').then((m) => ({ default: m.TarefasPage })),
)
const ChatPage = lazy(() => import('../pages/chat/ChatPage').then((m) => ({ default: m.ChatPage })))
const RankingPage = lazy(() =>
  import('../pages/ranking/RankingPage').then((m) => ({ default: m.RankingPage })),
)
const ComissoesPage = lazy(() =>
  import('../pages/comissoes/ComissoesPage').then((m) => ({ default: m.ComissoesPage })),
)
const AdmRedePage = lazy(() =>
  import('../pages/adm-rede/AdmRedePage').then((m) => ({ default: m.AdmRedePage })),
)
const PublicProposalPage = lazy(() =>
  import('../pages/proposta/PublicProposalPage').then((m) => ({
    default: m.PublicProposalPage,
  })),
)
const LegalPage = lazy(() =>
  import('../pages/legal/LegalPage').then((m) => ({ default: m.LegalPage })),
)
// App do celular (PWA) — /m
const MobileLayout = lazy(() =>
  import('../pages/mobile/MobileLayout').then((m) => ({ default: m.MobileLayout })),
)
const MobileHomePage = lazy(() =>
  import('../pages/mobile/MobileHomePage').then((m) => ({ default: m.MobileHomePage })),
)
const MobileLeadsPage = lazy(() =>
  import('../pages/mobile/MobileLeadsPage').then((m) => ({ default: m.MobileLeadsPage })),
)
const MobileNewLeadPage = lazy(() =>
  import('../pages/mobile/MobileNewLeadPage').then((m) => ({ default: m.MobileNewLeadPage })),
)
const MobileLeadPage = lazy(() =>
  import('../pages/mobile/MobileLeadPage').then((m) => ({ default: m.MobileLeadPage })),
)
const MobileAdhesionPage = lazy(() =>
  import('../pages/mobile/MobileAdhesionPage').then((m) => ({ default: m.MobileAdhesionPage })),
)
const MobileChatPage = lazy(() =>
  import('../pages/mobile/MobileChatPage').then((m) => ({ default: m.MobileChatPage })),
)
const MobileConversationPage = lazy(() =>
  import('../pages/mobile/MobileConversationPage').then((m) => ({
    default: m.MobileConversationPage,
  })),
)
const MobileTasksPage = lazy(() =>
  import('../pages/mobile/MobileTasksPage').then((m) => ({ default: m.MobileTasksPage })),
)
const MobileNotificationsPage = lazy(() =>
  import('../pages/mobile/MobileNotificationsPage').then((m) => ({
    default: m.MobileNotificationsPage,
  })),
)
const MobileOfferPage = lazy(() =>
  import('../pages/mobile/MobileOfferPage').then((m) => ({ default: m.MobileOfferPage })),
)
const MobileCommissionsPage = lazy(() =>
  import('../pages/mobile/MobileCommissionsPage').then((m) => ({
    default: m.MobileCommissionsPage,
  })),
)
const MobileProfilePage = lazy(() =>
  import('../pages/mobile/MobileProfilePage').then((m) => ({ default: m.MobileProfilePage })),
)
const AjudaPage = lazy(() =>
  import('../pages/ajuda/AjudaPage').then((m) => ({ default: m.AjudaPage })),
)
const ConfigPage = lazy(() =>
  import('../pages/config/ConfigPage').then((m) => ({ default: m.ConfigPage })),
)

export function AppRouter() {
  return (
    <Suspense fallback={<div style={{ height: '100vh' }} />}>
      <Routes>
        {/* Rota pública */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/p/:token" element={<PublicProposalPage />} />
        <Route path="/termos" element={<LegalPage kind="termos" />} />
        <Route path="/privacidade" element={<LegalPage kind="privacidade" />} />

        {/* Rotas protegidas */}
        <Route path="/app" element={<ProtectedRoute />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="metas" element={<MetasPage />} />
          {/* Aba Comercial (os funis de vendas). /app/kanban é o endereço antigo —
              continua valendo pros links de notificações e do chat. */}
          <Route path="comercial" element={<KanbanPage key="comercial" />} />
          <Route path="kanban" element={<KanbanPage key="comercial" />} />
          {/* Abas do administrativo: o mesmo Kanban, preso ao funil do sistema.
              A key remonta a página ao trocar de aba (o funil ativo é estado). */}
          <Route path="adm" element={<KanbanPage key="adm" systemFunnel="BACKOFFICE" />} />
          <Route
            path="pos-venda"
            element={<KanbanPage key="pos-venda" systemFunnel="POST_SALE" />}
          />
          {/* Funis da rede — Administrativo do Master (network.backoffice) */}
          <Route path="rede/:funil" element={<AdmRedePage />} />
          <Route path="adm-rede" element={<AdmRedePage />} />
          <Route path="tarefas" element={<TarefasPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="chat/:conversationId" element={<ChatPage />} />
          {/* Equipe (era uma página própria) virou uma aba dentro de Configurações */}
          <Route path="usuarios" element={<Navigate to="/app/config" replace />} />
          <Route path="config" element={<ConfigPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="admin/:id" element={<AdminOrganizationDetailPage />} />
          <Route path="ajuda" element={<AjudaPage />} />
          <Route path="perfil" element={<PerfilPage />} />
          <Route path="ranking" element={<RankingPage />} />
          <Route path="comissoes" element={<ComissoesPage />} />
        </Route>

        {/* App do celular (PWA instalável, com Web Push) */}
        <Route path="/m" element={<MobileLayout />}>
          <Route index element={<MobileHomePage />} />
          <Route path="leads" element={<MobileLeadsPage />} />
          <Route path="leads/novo" element={<MobileNewLeadPage />} />
          <Route path="leads/:id" element={<MobileLeadPage />} />
          <Route path="leads/:id/adesao" element={<MobileAdhesionPage />} />
          <Route path="tarefas" element={<MobileTasksPage />} />
          <Route path="comissoes" element={<MobileCommissionsPage />} />
          <Route path="chat" element={<MobileChatPage />} />
          <Route path="chat/:conversationId" element={<MobileConversationPage />} />
          <Route path="avisos" element={<MobileNotificationsPage />} />
          <Route path="oferta/:offerId" element={<MobileOfferPage />} />
          <Route path="perfil" element={<MobileProfilePage />} />
        </Route>

        {/* Raiz → home */}
        <Route path="/" element={<Navigate to="/app/home" replace />} />

        {/* 404 → login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  )
}
