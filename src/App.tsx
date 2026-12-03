import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { Home } from './components/Home'
import { Onboarding } from './components/Onboarding'
import { SignIn } from './components/SignIn'

function Screens() {
  const { session, loading, error, unit, signOut } = useAuth()

  if (loading) return <main className="card narrow">Loading…</main>
  if (!session) return <SignIn />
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
  return unit ? <Home /> : <Onboarding />
}

export default function App() {
  return (
    <AuthProvider>
      <Screens />
    </AuthProvider>
  )
}
