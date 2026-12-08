import { useState } from 'react'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { Onboarding } from './components/Onboarding'
import { SetPassword } from './components/SetPassword'
import { SignIn } from './components/SignIn'
import { AppLayout } from './layout/AppLayout'
import { clearNeedsPassword, needsPassword } from './lib/authCallback'
import {
  CalendarPage,
  InvitePage,
  MembersPage,
  RequestsPage,
  RequireRole,
  TankPage,
  TemplatesPage,
  UnitsPage,
} from './pages/pages'

function Screens() {
  const { session, loading, error, unit, profile, signOut } = useAuth()
  const [choosingPassword, setChoosingPassword] = useState(needsPassword)

  if (loading) return <main className="card narrow">Loading…</main>
  if (!session) return <SignIn />
  if (choosingPassword) {
    return (
      <SetPassword
        onDone={() => {
          clearNeedsPassword()
          setChoosingPassword(false)
        }}
      />
    )
  }
  if (error) {
    return (
      <main className="card narrow">
        <p className="error">{error}</p>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </main>
    )
  }
  // Admins have full access and don't need to belong to a unit.
  if (!unit && profile?.role !== 'admin') return <Onboarding />
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<CalendarPage />} />
          <Route path="tank" element={<TankPage />} />
          <Route
            path="templates"
            element={
              <RequireRole min="leader">
                <TemplatesPage />
              </RequireRole>
            }
          />
          <Route
            path="requests"
            element={
              <RequireRole min="leader">
                <RequestsPage />
              </RequireRole>
            }
          />
          <Route
            path="invite"
            element={
              <RequireRole min="leader">
                <InvitePage />
              </RequireRole>
            }
          />
          <Route
            path="members"
            element={
              <RequireRole min="admin">
                <MembersPage />
              </RequireRole>
            }
          />
          <Route path="units" element={<UnitsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Screens />
    </AuthProvider>
  )
}
