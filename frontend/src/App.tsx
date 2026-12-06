import { useEffect, useState } from 'react'
import {
  authApi,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setSessionExpiredHandler,
} from './api/client'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import type { User } from './types/auth'

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState(() =>
    Boolean(getAccessToken() || getRefreshToken()),
  )
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null)
      setSessionNotice('Your session expired. Please sign in again.')
    })

    return () => {
      setSessionExpiredHandler(null)
    }
  }, [])

  useEffect(() => {
    if (!getAccessToken() && !getRefreshToken()) {
      return
    }

    let active = true
    authApi
      .me()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser)
          setSessionNotice(null)
        }
      })
      .catch(() => {
        if (active) {
          clearTokens()
          setUser(null)
        }
      })
      .finally(() => {
        if (active) {
          setInitializing(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">
          Loading session...
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <LoginPage
        sessionNotice={sessionNotice}
        onSuccess={(loggedInUser) => {
          setSessionNotice(null)
          setUser(loggedInUser)
        }}
      />
    )
  }

  return (
    <HomePage
      user={user}
      onUserUpdated={setUser}
      onLogout={() => {
        setSessionNotice(null)
        setUser(null)
      }}
    />
  )
}

export default App
