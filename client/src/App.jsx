import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import { api, getApiError } from './api'
import AuthPage from './components/AuthPage'
import KanbanBoard from './components/KanbanBoard'
import './App.css'

export default function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    api.get('/check-session')
      .then(({ data }) => setUser(data.user))
      .catch((error) => {
        if (error.response?.status !== 401) console.error(getApiError(error))
      })
      .finally(() => setCheckingSession(false))
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/logout')
    } finally {
      setUser(null)
    }
  }, [])

  if (checkingSession) {
    return (
      <main className="session-loader" aria-live="polite">
        <div className="brand-mark"><CheckCircle2 size={24} /></div>
        <LoaderCircle className="spin" size={24} />
        <span>Restoring your workspace…</span>
      </main>
    )
  }

  return user
    ? <KanbanBoard user={user} onLogout={logout} />
    : <AuthPage onAuthenticated={setUser} />
}
