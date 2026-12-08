import { useEffect, useState } from 'react'
import {
  authApi,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setSessionExpiredHandler,
} from './api/client'
import { BrandMark } from './components/BrandMark'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import type { User } from './types/auth'

type SkeletonRoute =
  | 'overview'
  | 'projects'
  | 'profile'
  | 'project-board'
  | 'project-list'
  | 'project-members'
  | 'ticket-detail'

function detectSkeletonRoute(pathname: string): SkeletonRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/projects') return 'projects'
  if (clean === '/profile') return 'profile'
  if (/^\/projects\/[^/]+\/tickets\/[^/]+$/i.test(clean)) {
    return 'ticket-detail'
  }
  if (/^\/projects\/[^/]+\/list$/i.test(clean)) return 'project-list'
  if (/^\/projects\/[^/]+\/members$/i.test(clean)) return 'project-members'
  if (/^\/projects\/[^/]+$/i.test(clean)) return 'project-board'
  return 'overview'
}

function AppSessionSkeleton() {
  const kind = detectSkeletonRoute(window.location.pathname)

  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="flex min-h-screen bg-[#FAF7F2] text-[#231A16]"
    >
      {/* Espresso Sidebar Skeleton */}
      <aside className="hidden w-64 shrink-0 border-r border-[#E7E0D6] bg-[#1E1714] lg:block">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <div className="flex items-center gap-2.5">
              <BrandMark size="sm" />
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-white">LaneBoard</p>
                <p className="text-[11px] text-[#B8ABA1]">Team Workspace</p>
              </div>
            </div>
            <div className="h-6 w-6 animate-pulse rounded-lg bg-white/10" />
          </div>

          <div className="flex-1 space-y-6 px-3 py-4">
            <div className="space-y-2">
              <div className="mx-2.5 h-3 w-20 animate-pulse rounded bg-white/10" />
              <div className="h-9 animate-pulse rounded-lg bg-white/10" />
              <div className="h-9 animate-pulse rounded-lg bg-white/[0.06]" />
              <div className="h-9 animate-pulse rounded-lg bg-white/[0.06]" />
            </div>

            <div className="space-y-2">
              <div className="mx-2.5 h-3 w-24 animate-pulse rounded bg-white/10" />
              <div className="h-7 animate-pulse rounded-lg bg-white/[0.06]" />
              <div className="h-7 animate-pulse rounded-lg bg-white/[0.06]" />
            </div>
          </div>

          <div className="border-t border-white/10 p-3">
            <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/[0.04]" />
          </div>
        </div>
      </aside>

      {/* Main Column Skeleton */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#E7E0D6] bg-white/90 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="h-4 w-20 animate-pulse rounded bg-[#EFE8DF]" />
            <div className="h-4 w-28 animate-pulse rounded bg-[#E7E0D6]" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="hidden h-7 w-28 animate-pulse rounded-full bg-[#EFE8DF] sm:block" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-[#E9B8AB]/60" />
            <div className="h-8 w-20 animate-pulse rounded-lg bg-[#EFE8DF]" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {kind === 'projects' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <div className="h-7 w-32 animate-pulse rounded-lg bg-[#E7E0D6]" />
                  <div className="h-4 w-64 animate-pulse rounded bg-[#EFE8DF]" />
                </div>
                <div className="h-9 w-32 animate-pulse rounded-xl bg-[#E9B8AB]/60" />
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-44 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-5"
                  />
                ))}
              </div>
            </div>
          )}

          {kind === 'profile' && (
            <div className="max-w-2xl space-y-6">
              <div className="space-y-2">
                <div className="h-7 w-44 animate-pulse rounded-lg bg-[#E7E0D6]" />
                <div className="h-4 w-64 animate-pulse rounded bg-[#EFE8DF]" />
              </div>
              <div className="h-72 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6" />
            </div>
          )}

          {kind === 'ticket-detail' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="h-8 w-44 animate-pulse rounded-xl bg-[#E7E0D6]" />
                <div className="h-8 w-24 animate-pulse rounded-xl bg-[#EFE8DF]" />
              </div>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-8">
                  <div className="h-64 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
                  <div className="h-48 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
                </div>
                <div className="space-y-6 lg:col-span-4">
                  <div className="h-80 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
                  <div className="h-44 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
                </div>
              </div>
            </div>
          )}

          {(kind === 'project-board' ||
            kind === 'project-list' ||
            kind === 'project-members') && (
            <div className="space-y-6">
              <div className="h-5 w-32 animate-pulse rounded bg-[#EFE8DF]" />
              <div className="h-40 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
              {kind === 'project-board' ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
                  {[0, 1, 2, 3].map((col) => (
                    <div
                      key={col}
                      className="h-96 animate-pulse rounded-2xl border border-[#E7E0D6] bg-[#F3EDE4]/70"
                    />
                  ))}
                </div>
              ) : (
                <div className="h-80 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white" />
              )}
            </div>
          )}

          {kind === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-7 w-64 animate-pulse rounded-lg bg-[#E7E0D6]" />
                  <div className="h-4 w-80 animate-pulse rounded bg-[#EFE8DF]" />
                </div>
                <div className="flex gap-2.5">
                  <div className="h-9 w-28 animate-pulse rounded-xl bg-[#EFE8DF]" />
                  <div className="h-9 w-32 animate-pulse rounded-xl bg-[#E9B8AB]/60" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((card) => (
                  <div
                    key={card}
                    className="h-28 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-5"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="h-64 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white lg:col-span-7" />
                <div className="h-64 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white lg:col-span-5" />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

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
    return <AppSessionSkeleton />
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
