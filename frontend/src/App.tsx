import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { RequireAuth } from './components/auth/RequireAuth'
import { Layout } from './components/layout/Layout'
import { AdminAuditLogPage } from './pages/admin/AdminAuditLogPage'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminScoringRulesPage } from './pages/admin/AdminScoringRulesPage'
import { AdminUserStatementPage } from './pages/admin/AdminUserStatementPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { LoginPage } from './pages/LoginPage'
import { MyIdeasPage } from './pages/MyIdeasPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RankingPage } from './pages/RankingPage'

/**
 * Rotas. /minhas-ideias exige login de colaborador; /admin exige ADMIN
 * (anônimo → /login; papel errado → tela 403).
 */
export default function App() {
  return (
    <Routes>
      <Route
        element={
          <Layout>
            <Outlet />
          </Layout>
        }
      >
        <Route index element={<RankingPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route element={<RequireAuth role="USER" />}>
          <Route path="minhas-ideias" element={<MyIdeasPage />} />
        </Route>
        <Route
          path="admin"
          element={
            <RequireAuth role="ADMIN">
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="usuarios" replace />} />
          <Route path="usuarios" element={<AdminUsersPage />} />
          <Route path="usuarios/:userId" element={<AdminUserStatementPage />} />
          <Route path="regras" element={<AdminScoringRulesPage />} />
          <Route path="auditoria" element={<AdminAuditLogPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
