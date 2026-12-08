import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  KanbanSquare,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ApiError, authApi, healthApi, projectsApi } from '../api/client'
import { BrandMark } from '../components/BrandMark'
import { CreateProjectModal } from '../components/CreateProjectModal'
import { ProjectDetailView } from '../components/ProjectDetailView'
import { RoleBadge } from '../components/RoleBadge'
import { TicketDetailView } from '../components/TicketDetailView'
import type { HealthResponse, User } from '../types/auth'
import type { Project } from '../types/projects'
import { useAppRouter } from '../utils/router'

interface HomePageProps {
  user: User
  onUserUpdated: (user: User) => void
  onLogout: () => void
}

interface NavItem {
  id: 'overview' | 'projects' | 'profile'
  label: string
  icon: typeof LayoutDashboard
}

const ACTIVE_NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'profile', label: 'Account Profile', icon: UserCheck },
]

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'LB'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function ProjectsGridSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading projects"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="flex animate-pulse flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-12 rounded-md bg-[#E7E0D6]" />
              <div className="h-5 w-16 rounded-full bg-[#F3EDE4]" />
            </div>
            <div className="mt-3.5 h-5 w-3/4 rounded bg-[#EFE8DF]" />
            <div className="mt-2 space-y-1.5">
              <div className="h-3 w-full rounded bg-[#F3EDE4]" />
              <div className="h-3 w-2/3 rounded bg-[#F3EDE4]" />
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#F3EDE4] pt-3">
            <div className="h-3 w-20 rounded bg-[#F3EDE4]" />
            <div className="h-3 w-16 rounded bg-[#F3EDE4]" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ProjectShellSkeleton({ view }: { view: 'board' | 'list' | 'members' }) {
  return (
    <div aria-busy="true" aria-label="Loading project" className="space-y-6">
      <div className="h-6 w-32 animate-pulse rounded-lg bg-[#EFE8DF]" />
      <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-14 rounded-lg bg-[#E7E0D6]" />
              <div className="h-7 w-48 rounded-lg bg-[#EFE8DF]" />
              <div className="h-5 w-16 rounded-full bg-[#F3EDE4]" />
            </div>
            <div className="h-4 w-80 max-w-full rounded bg-[#F3EDE4]" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-28 rounded-xl bg-[#E9B8AB]/60" />
            <div className="h-9 w-24 rounded-xl bg-[#F3EDE4]" />
          </div>
        </div>
        <div className="mt-5 flex gap-2 border-t border-[#F3EDE4] pt-4">
          <div className="h-8 w-24 rounded-lg bg-[#E7E0D6]" />
          <div className="h-8 w-20 rounded-lg bg-[#F3EDE4]" />
          <div className="h-8 w-24 rounded-lg bg-[#F3EDE4]" />
        </div>
      </div>

      {view === 'board' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((col) => (
            <div
              key={col}
              className="h-96 animate-pulse rounded-2xl border border-[#E7E0D6] bg-[#F3EDE4]/70 p-4"
            >
              <div className="mb-4 h-4 w-24 rounded bg-[#E7E0D6]" />
              <div className="space-y-3">
                <div className="h-24 rounded-xl border border-[#E7E0D6] bg-white" />
                <div className="h-24 rounded-xl border border-[#E7E0D6] bg-white" />
              </div>
            </div>
          ))}
        </div>
      )}

      {view !== 'board' && (
        <div className="h-80 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs" />
      )}
    </div>
  )
}

function TicketShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading ticket" className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-8 w-44 animate-pulse rounded-xl bg-[#E7E0D6]" />
        <div className="h-8 w-24 animate-pulse rounded-xl bg-[#EFE8DF]" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="h-64 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6" />
        </div>
        <div className="space-y-6 lg:col-span-4">
          <div className="h-80 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6" />
        </div>
      </div>
    </div>
  )
}

export function HomePage({ user, onUserUpdated, onLogout }: HomePageProps) {
  const { route, navigate } = useAppRouter()
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [projectBanner, setProjectBanner] = useState<string | null>(null)

  const [projects, setProjects] = useState<Project[]>([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [projectsError, setProjectsError] = useState<string | null>(null)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

  const [checkingSession, setCheckingSession] = useState(false)
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const initials = useMemo(() => getInitials(user.full_name), [user.full_name])

  const activeProjectKey =
    route.name === 'project-detail' || route.name === 'ticket-detail'
      ? route.projectKey
      : null

  const activeProject = useMemo(() => {
    if (!activeProjectKey) return null
    return (
      projects.find((p) => p.key.toUpperCase() === activeProjectKey) ?? null
    )
  }, [projects, activeProjectKey])

  useEffect(() => {
    let active = true

    healthApi
      .check()
      .then((data) => {
        if (active) {
          setHealth(data)
          setHealthError(null)
        }
      })
      .catch((err) => {
        if (active) {
          setHealth(null)
          setHealthError(
            err instanceof ApiError ? err.detail : 'Service unavailable',
          )
        }
      })

    projectsApi
      .list()
      .then((list) => {
        if (active) {
          setProjects(list)
          setProjectsError(null)
        }
      })
      .catch((err) => {
        if (active) {
          setProjectsError(
            err instanceof ApiError ? err.detail : 'Could not load projects.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setProjectsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function handleRefreshHealth() {
    setCheckingHealth(true)
    try {
      const data = await healthApi.check()
      setHealth(data)
      setHealthError(null)
    } catch (err) {
      setHealth(null)
      setHealthError(
        err instanceof ApiError ? err.detail : 'Service unavailable',
      )
    } finally {
      setCheckingHealth(false)
    }
  }

  async function handleVerifySession() {
    setCheckingSession(true)
    setSessionFeedback(null)
    try {
      const freshUser = await authApi.me()
      onUserUpdated(freshUser)
      const verifiedTime = new Date().toLocaleTimeString()
      setSessionFeedback(`Session verified at ${verifiedTime}.`)
    } catch (err) {
      setSessionFeedback(
        err instanceof ApiError ? err.detail : 'Could not verify session.',
      )
    } finally {
      setCheckingSession(false)
    }
  }

  async function handleLogoutClick() {
    setLoggingOut(true)
    try {
      await authApi.logout()
    } finally {
      setLoggingOut(false)
      window.history.replaceState(null, '', '/')
      onLogout()
    }
  }

  function openProject(projectKey: string) {
    setProjectBanner(null)
    navigate({ name: 'project-detail', projectKey, view: 'board' })
    setMobileMenuOpen(false)
  }

  function handleProjectCreated(created: Project) {
    setProjects((prev) => [created, ...prev])
    setShowCreateModal(false)
    openProject(created.key)
  }

  function handleProjectUpdated(updated: Project) {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    if (
      route.name === 'project-detail' &&
      updated.key.toUpperCase() !== route.projectKey
    ) {
      navigate(
        {
          name: 'project-detail',
          projectKey: updated.key,
          view: route.view,
        },
        { replace: true },
      )
    }
  }

  const isHealthy = Boolean(health && health.database === 'connected')

  function renderSidebarContent(isMobile: boolean) {
    const compact = !isMobile && sidebarCollapsed
    const brandContent = (
      <>
        <BrandMark size="sm" />
        {!compact && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              LaneBoard
            </p>
            <p className="truncate text-[11px] text-[#B8ABA1]">
              Team Workspace
            </p>
          </div>
        )}
      </>
    )

    return (
      <div className="flex h-full flex-col bg-[#1E1714] text-[#D7CCC4]">
        {/* Workspace Header */}
        <div
          className={`flex h-16 items-center border-b border-white/10 px-4 ${
            compact ? 'justify-center' : 'justify-between'
          }`}
        >
          {isMobile ? (
            <div className="flex items-center gap-2.5 overflow-hidden">
              {brandContent}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg text-left transition hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2593F]"
            >
              {brandContent}
            </button>
          )}

          {!isMobile && !compact && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="cursor-pointer rounded-lg p-1.5 text-[#B8ABA1] transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="cursor-pointer rounded-lg p-1.5 text-[#B8ABA1] transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {!isMobile && compact && (
          <div className="flex justify-center border-b border-white/10 py-2.5">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="cursor-pointer rounded-lg p-1.5 text-[#B8ABA1] transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          <div>
            {!compact && (
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#9C8E83]">
                Workspace
              </p>
            )}
            <ul className="space-y-1">
              {ACTIVE_NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const isActive =
                  route.name === item.id ||
                  (item.id === 'projects' &&
                    (route.name === 'project-detail' ||
                      route.name === 'ticket-detail'))
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setProjectBanner(null)
                        navigate({ name: item.id })
                        setMobileMenuOpen(false)
                      }}
                      title={compact ? item.label : undefined}
                      className={`flex w-full items-center rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                        compact ? 'justify-center' : 'justify-between'
                      } ${
                        isActive
                          ? 'bg-[#C2593F]/20 text-white ring-1 ring-inset ring-[#C2593F]/50'
                          : 'text-[#B8ABA1] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#E8846B]' : 'text-[#B8ABA1]'
                          }`}
                        />
                        {!compact && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </div>
                      {!compact && item.id === 'projects' && (
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#E7E0D6]">
                          {projects.length}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          {/* Quick Project List in Sidebar */}
          {!compact && (projectsLoading || projects.length > 0) && (
            <div>
              <div className="mb-2 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9C8E83]">
                  Your Projects
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  aria-label="New project"
                  className="rounded p-0.5 text-[#B8ABA1] hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {projectsLoading ? (
                <div className="space-y-1.5 px-1">
                  {[0, 1].map((item) => (
                    <div
                      key={item}
                      className="h-7 animate-pulse rounded-lg bg-white/[0.06]"
                    />
                  ))}
                </div>
              ) : (
                <ul className="space-y-1">
                  {projects.slice(0, 6).map((proj) => {
                    const isCurrent =
                      activeProjectKey === proj.key.toUpperCase()
                    return (
                      <li key={proj.id}>
                        <button
                          type="button"
                          onClick={() => openProject(proj.key)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                            isCurrent
                              ? 'bg-white/10 font-medium text-white'
                              : 'text-[#B8ABA1] hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{proj.name}</span>
                          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#E7E0D6]">
                            {proj.key}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </nav>

        {/* Pinned User Profile + Logout Footer */}
        <div className="border-t border-white/10 p-3">
          {compact ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${user.full_name} (${user.email})`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C2593F]/25 text-xs font-semibold text-[#F5D0C5] ring-1 ring-[#E8846B]/40"
              >
                {initials}
              </div>
              <button
                type="button"
                onClick={handleLogoutClick}
                disabled={loggingOut}
                title="Log out"
                aria-label="Log out"
                className="rounded-lg p-2 text-[#B8ABA1] transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#C2593F]/25 text-xs font-semibold text-[#F5D0C5] ring-1 ring-[#E8846B]/40">
                  {initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#1E1714] bg-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {user.full_name}
                  </p>
                  <p className="truncate text-[11px] text-[#B8ABA1]">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogoutClick}
                disabled={loggingOut}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-[#E7E0D6] transition hover:bg-white/10 hover:text-white disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? 'Logging out...' : 'Log out'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#FAF7F2] text-[#231A16]">
      {/* Desktop Fixed Left Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E7E0D6] transition-all duration-200 lg:block ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1E1714]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E7E0D6] bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#E7E0D6] p-2 text-[#6E6259] transition hover:bg-[#F3EDE4] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
              <span className="font-medium text-[#9C8E83]">Workspace</span>
              <ChevronRight className="h-4 w-4 text-[#C6B9AE]" />
              {route.name === 'project-detail' && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'projects' })}
                    className="font-medium text-[#6E6259] hover:text-[#231A16]"
                  >
                    Projects
                  </button>
                  <ChevronRight className="h-4 w-4 text-[#C6B9AE]" />
                  <span className="font-semibold text-[#231A16]">
                    {route.projectKey}
                  </span>
                </>
              )}
              {route.name === 'ticket-detail' && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'projects' })}
                    className="font-medium text-[#6E6259] hover:text-[#231A16]"
                  >
                    Projects
                  </button>
                  <ChevronRight className="h-4 w-4 text-[#C6B9AE]" />
                  <button
                    type="button"
                    onClick={() =>
                      navigate({
                        name: 'project-detail',
                        projectKey: route.projectKey,
                        view: route.returnView,
                      })
                    }
                    className="font-medium text-[#6E6259] hover:text-[#231A16]"
                  >
                    {route.projectKey}
                  </button>
                  <ChevronRight className="h-4 w-4 text-[#C6B9AE]" />
                  <span className="font-semibold text-[#231A16]">
                    {route.ticketKey}
                  </span>
                </>
              )}
              {route.name !== 'project-detail' &&
                route.name !== 'ticket-detail' && (
                  <span className="font-semibold text-[#231A16]">
                    {ACTIVE_NAV_ITEMS.find((i) => i.id === route.name)?.label ??
                      'Projects'}
                  </span>
                )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {isHealthy && (
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>System Online</span>
              </span>
            )}
            {healthError && (
              <span className="hidden items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                <span>{healthError}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2593F] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#A84830]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={handleLogoutClick}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#231A16] transition hover:bg-[#FAF7F2] disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5 text-[#6E6259]" />
              <span className="hidden sm:inline">
                {loggingOut ? 'Signing out...' : 'Log out'}
              </span>
            </button>
          </div>
        </header>

        {/* Right Main Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {route.name === 'projects' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#231A16]">
                    Projects
                  </h1>
                  <p className="mt-1 text-sm text-[#6E6259]">
                    Projects you belong to and your assigned access level.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Project</span>
                </button>
              </div>

              {projectsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{projectsError}</span>
                </div>
              )}

              {projectsLoading ? (
                <ProjectsGridSkeleton />
              ) : projects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-white p-12 text-center">
                  <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF1ED] text-[#C2593F]">
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-semibold text-[#231A16]">
                    No projects yet
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-[#6E6259]">
                    Create your first project to organize team members and
                    roles.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 hover:bg-[#A84830]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Project</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {projects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => openProject(project.key)}
                      className="group flex flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-white p-5 text-left shadow-2xs transition hover:border-[#C2593F]/60 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-[#231A16] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                            {project.key}
                          </span>
                          <RoleBadge role={project.my_role} />
                        </div>

                        <h2 className="mt-3 flex items-center justify-between text-base font-semibold text-[#231A16] group-hover:text-[#A84830]">
                          <span className="truncate">{project.name}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-[#C6B9AE] transition group-hover:text-[#C2593F]" />
                        </h2>

                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6E6259]">
                          {project.description || 'No description provided.'}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#F3EDE4] pt-3 text-xs text-[#6E6259]">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#9C8E83]" />
                          <span>
                            {project.member_count}{' '}
                            {project.member_count === 1 ? 'member' : 'members'}
                          </span>
                        </span>
                        <span className="tabular-nums">
                          {new Date(project.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {route.name === 'project-detail' && (
            <>
              {projectsLoading ? (
                <ProjectShellSkeleton view={route.view} />
              ) : activeProject ? (
                <ProjectDetailView
                  key={activeProject.id}
                  projectId={activeProject.id}
                  currentUserId={user.id}
                  section={route.view}
                  onSectionChange={(nextView) => {
                    setProjectBanner(null)
                    navigate({
                      name: 'project-detail',
                      projectKey: activeProject.key,
                      view: nextView,
                    })
                  }}
                  onBack={() => navigate({ name: 'projects' })}
                  onProjectUpdated={handleProjectUpdated}
                  onOpenTicket={(projectKey, ticketKey, fromView) => {
                    setProjectBanner(null)
                    navigate({
                      name: 'ticket-detail',
                      projectKey,
                      ticketKey,
                      returnView: fromView,
                    })
                  }}
                  bannerMessage={projectBanner}
                />
              ) : (
                <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
                  <p>Project &ldquo;{route.projectKey}&rdquo; was not found.</p>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'projects' })}
                    className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Back to Projects
                  </button>
                </div>
              )}
            </>
          )}

          {route.name === 'ticket-detail' && (
            <>
              {projectsLoading ? (
                <TicketShellSkeleton />
              ) : activeProject ? (
                <TicketDetailView
                  key={`${activeProject.id}-${route.ticketKey}`}
                  project={activeProject}
                  ticketKey={route.ticketKey}
                  currentUserId={user.id}
                  onBackToProject={() =>
                    navigate({
                      name: 'project-detail',
                      projectKey: activeProject.key,
                      view: route.returnView,
                    })
                  }
                  onDeleted={() => {
                    setProjectBanner(`Deleted ticket ${route.ticketKey}.`)
                    navigate(
                      {
                        name: 'project-detail',
                        projectKey: activeProject.key,
                        view: route.returnView,
                      },
                      { replace: true },
                    )
                  }}
                />
              ) : (
                <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
                  <p>Project &ldquo;{route.projectKey}&rdquo; was not found.</p>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'projects' })}
                    className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Back to Projects
                  </button>
                </div>
              )}
            </>
          )}

          {route.name === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#231A16]">
                    Welcome back, {user.full_name}
                  </h1>
                  <p className="mt-1 text-sm text-[#6E6259]">
                    Here is an overview of your workspace projects and session
                    status.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleRefreshHealth()}
                    disabled={checkingHealth}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#231A16] shadow-2xs transition hover:bg-[#FAF7F2] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh Status</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleVerifySession}
                    disabled={checkingSession}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830] disabled:opacity-60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {checkingSession ? 'Verifying...' : 'Verify Session'}
                    </span>
                  </button>
                </div>
              </div>

              {sessionFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E9B8AB] bg-[#FDF1ED] px-4 py-2.5 text-sm text-[#9E3F28]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C2593F]" />
                  <span>{sessionFeedback}</span>
                </div>
              )}

              <section
                aria-label="Workspace summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Projects
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDF1ED] text-[#C2593F]">
                      <FolderKanban className="h-4 w-4" />
                    </div>
                  </div>
                  {projectsLoading ? (
                    <div className="mt-3 h-7 w-10 animate-pulse rounded bg-[#EFE8DF]" />
                  ) : (
                    <p className="mt-3 text-xl font-semibold text-[#231A16]">
                      {projects.length}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-[#6E6259]">
                    Active memberships
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Workspace
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Activity className="h-4 w-4" />
                    </div>
                  </div>
                  {!health && !healthError ? (
                    <div className="mt-3 h-7 w-20 animate-pulse rounded bg-[#EFE8DF]" />
                  ) : (
                    <p className="mt-3 text-xl font-semibold text-[#231A16]">
                      {isHealthy ? 'Online' : 'Offline'}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-[#6E6259]">
                    Service availability
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Session
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                      <KeyRound className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-[#231A16]">
                    Authenticated
                  </p>
                  <p className="mt-1 text-xs text-[#6E6259]">
                    Signed in securely
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Account
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3EDE4] text-[#6E6259]">
                      <UserCheck className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-[#231A16]">
                    {user.is_active ? 'Active' : 'Inactive'}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#6E6259]">
                    Member #{user.id}
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-2xl border border-[#E7E0D6] bg-white shadow-2xs lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-[#F3EDE4] px-6 py-4">
                    <div>
                      <h2 className="text-base font-semibold text-[#231A16]">
                        Recent Projects
                      </h2>
                      <p className="text-xs text-[#6E6259]">
                        Jump straight into a project workspace
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate({ name: 'projects' })}
                      className="text-xs font-semibold text-[#C2593F] hover:text-[#A84830]"
                    >
                      View all
                    </button>
                  </div>

                  {projectsLoading ? (
                    <div className="divide-y divide-[#F3EDE4]">
                      {[0, 1, 2].map((item) => (
                        <div
                          key={item}
                          className="flex animate-pulse items-center justify-between px-6 py-3.5"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-6 w-12 rounded bg-[#E7E0D6]" />
                            <div className="space-y-1.5">
                              <div className="h-4 w-36 rounded bg-[#EFE8DF]" />
                              <div className="h-3 w-20 rounded bg-[#F3EDE4]" />
                            </div>
                          </div>
                          <div className="h-5 w-16 rounded-full bg-[#F3EDE4]" />
                        </div>
                      ))}
                    </div>
                  ) : projects.length === 0 ? (
                    <div className="p-6 text-sm text-[#6E6259]">
                      You have no projects yet. Create one using the New Project
                      button above.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F3EDE4]">
                      {projects.slice(0, 5).map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => openProject(proj.key)}
                          className="flex w-full items-center justify-between px-6 py-3.5 text-left transition hover:bg-[#FAF7F2]"
                        >
                          <div className="flex items-center gap-3">
                            <span className="rounded bg-[#231A16] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                              {proj.key}
                            </span>
                            <div>
                              <p className="text-sm font-medium text-[#231A16]">
                                {proj.name}
                              </p>
                              <p className="text-xs text-[#6E6259]">
                                {proj.member_count}{' '}
                                {proj.member_count === 1 ? 'member' : 'members'}
                              </p>
                            </div>
                          </div>
                          <RoleBadge role={proj.my_role} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-6 lg:col-span-5">
                  <div className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
                    <h2 className="text-base font-semibold text-[#231A16]">
                      Account Summary
                    </h2>
                    <dl className="mt-4 divide-y divide-[#F3EDE4] text-sm">
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-[#6E6259]">Name</dt>
                        <dd className="font-medium text-[#231A16]">
                          {user.full_name}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-[#6E6259]">Email</dt>
                        <dd className="font-medium text-[#231A16]">
                          {user.email}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-[#6E6259]">Joined</dt>
                        <dd className="text-[#6E6259]">
                          {new Date(user.created_at).toLocaleDateString()}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-2xs">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      <KanbanSquare className="h-3.5 w-3.5 text-[#C2593F]" />
                      <span>Project Workspaces</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#6E6259]">
                      Open any project to manage tickets on the Kanban board,
                      search and filter the list view, add comments, and review
                      activity history.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {route.name === 'profile' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#231A16]">
                  Account Profile
                </h1>
                <p className="mt-1 text-sm text-[#6E6259]">
                  Review your personal details and workspace membership.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
                <div className="flex items-center gap-4 border-b border-[#F3EDE4] pb-6">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C2593F] text-lg font-bold text-white shadow-sm">
                    {initials}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-[#231A16]">
                      {user.full_name}
                    </h2>
                    <p className="text-sm text-[#6E6259]">{user.email}</p>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#FAF7F2] p-4">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Member ID
                    </dt>
                    <dd className="mt-1 font-mono text-sm text-[#231A16]">
                      #{user.id}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] p-4">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Status
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-emerald-700">
                      {user.is_active ? 'Active' : 'Inactive'}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] p-4 sm:col-span-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
                      Joined
                    </dt>
                    <dd className="mt-1 text-sm text-[#231A16]">
                      {new Date(user.created_at).toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </main>
      </div>

      {showCreateModal && (
        <CreateProjectModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleProjectCreated}
        />
      )}
    </div>
  )
}
