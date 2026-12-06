import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock,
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
  Search,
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
import type { HealthResponse, User } from '../types/auth'
import type { Project } from '../types/projects'

interface HomePageProps {
  user: User
  onUserUpdated: (user: User) => void
  onLogout: () => void
}

type NavSection = 'overview' | 'projects' | 'project-detail' | 'profile' | 'security'

interface NavItem {
  id: 'overview' | 'projects' | 'profile' | 'security'
  label: string
  icon: typeof LayoutDashboard
}

const ACTIVE_NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'profile', label: 'Account Profile', icon: UserCheck },
  { id: 'security', label: 'Session & Security', icon: ShieldCheck },
]

const UPCOMING_NAV_ITEMS = [
  { label: 'Board & Tickets', icon: KanbanSquare, badge: 'Soon' },
  { label: 'Activity', icon: Clock, badge: 'Soon' },
]

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'LB'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function HomePage({ user, onUserUpdated, onLogout }: HomePageProps) {
  const [activeTab, setActiveTab] = useState<NavSection>('projects')
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    null,
  )
  const [showCreateModal, setShowCreateModal] = useState(false)

  const [projects, setProjects] = useState<Project[]>([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [projectsError, setProjectsError] = useState<string | null>(null)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [navFilter, setNavFilter] = useState('')

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

  const [checkingSession, setCheckingSession] = useState(false)
  const [lastVerifiedAt, setLastVerifiedAt] = useState<string | null>(null)
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const initials = useMemo(() => getInitials(user.full_name), [user.full_name])

  const filteredNavItems = useMemo(() => {
    const query = navFilter.trim().toLowerCase()
    if (!query) return ACTIVE_NAV_ITEMS
    return ACTIVE_NAV_ITEMS.filter((item) =>
      item.label.toLowerCase().includes(query),
    )
  }, [navFilter])

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  )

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
      setLastVerifiedAt(verifiedTime)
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
      onLogout()
    }
  }

  function openProject(projectId: number) {
    setSelectedProjectId(projectId)
    setActiveTab('project-detail')
    setMobileMenuOpen(false)
  }

  function handleProjectCreated(created: Project) {
    setProjects((prev) => [created, ...prev])
    setShowCreateModal(false)
    openProject(created.id)
  }

  function handleProjectUpdated(updated: Project) {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
  }

  const isHealthy = Boolean(health && health.database === 'connected')

  function renderSidebarContent(isMobile: boolean) {
    const compact = !isMobile && sidebarCollapsed

    return (
      <div className="flex h-full flex-col bg-slate-950 text-slate-300">
        {/* Workspace Header */}
        <div
          className={`flex h-16 items-center border-b border-white/10 px-4 ${
            compact ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <BrandMark size="sm" />
            {!compact && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  LaneBoard
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  Team Workspace
                </p>
              </div>
            )}
          </div>

          {!isMobile && !compact && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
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
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Nav Filter */}
        {!compact && (
          <div className="px-3.5 pt-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Search navigation..."
                aria-label="Filter navigation"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none transition focus:border-indigo-400/60 focus:bg-white/[0.07]"
              />
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          <div>
            {!compact && (
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Workspace
              </p>
            )}
            <ul className="space-y-1">
              {filteredNavItems.map((item) => {
                const Icon = item.icon
                const isActive =
                  activeTab === item.id ||
                  (item.id === 'projects' && activeTab === 'project-detail')
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id)
                        setMobileMenuOpen(false)
                      }}
                      title={compact ? item.label : undefined}
                      className={`flex w-full items-center rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                        compact ? 'justify-center' : 'justify-between'
                      } ${
                        isActive
                          ? 'bg-indigo-600/20 text-white ring-1 ring-inset ring-indigo-500/35'
                          : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-indigo-400' : 'text-slate-400'
                          }`}
                        />
                        {!compact && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </div>
                      {!compact && item.id === 'projects' && (
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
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
          {!compact && projects.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Your Projects
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  aria-label="New project"
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <ul className="space-y-1">
                {projects.slice(0, 6).map((proj) => {
                  const isCurrent =
                    activeTab === 'project-detail' &&
                    selectedProjectId === proj.id
                  return (
                    <li key={proj.id}>
                      <button
                        type="button"
                        onClick={() => openProject(proj.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                          isCurrent
                            ? 'bg-white/10 font-medium text-white'
                            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                        }`}
                      >
                        <span className="truncate">{proj.name}</span>
                        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {proj.key}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          <div>
            {!compact && (
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Planning
              </p>
            )}
            <ul className="space-y-1">
              {UPCOMING_NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.label}>
                    <div
                      title={
                        compact ? `${item.label} (${item.badge})` : undefined
                      }
                      className={`flex items-center rounded-lg px-2.5 py-2 text-sm text-slate-500 ${
                        compact ? 'justify-center' : 'justify-between'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <Icon className="h-4 w-4 shrink-0 text-slate-600" />
                        {!compact && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </div>
                      {!compact && (
                        <span className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {item.badge}
                        </span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </nav>

        {/* Pinned User Profile + Logout Footer */}
        <div className="border-t border-white/10 p-3">
          {compact ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${user.full_name} (${user.email})`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/30"
              >
                {initials}
              </div>
              <button
                type="button"
                onClick={handleLogoutClick}
                disabled={loggingOut}
                title="Log out"
                aria-label="Log out"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="flex items-center gap-2.5">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/30">
                  {initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {user.full_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogoutClick}
                disabled={loggingOut}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white disabled:opacity-60"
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Left Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 transition-all duration-200 lg:block ${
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
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
              <span className="font-medium text-slate-400">Workspace</span>
              <ChevronRight className="h-4 w-4 text-slate-300" />
              {activeTab === 'project-detail' && selectedProject ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className="font-medium text-slate-500 hover:text-slate-900"
                  >
                    Projects
                  </button>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                  <span className="font-semibold text-slate-900">
                    {selectedProject.key}
                  </span>
                </>
              ) : (
                <span className="font-semibold text-slate-900">
                  {ACTIVE_NAV_ITEMS.find((i) => i.id === activeTab)?.label ??
                    'Overview'}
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
              <span className="hidden items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                <span>{healthError}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={handleLogoutClick}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">
                {loggingOut ? 'Signing out...' : 'Log out'}
              </span>
            </button>
          </div>
        </header>

        {/* Right Main Body */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {activeTab === 'projects' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                    Projects
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Projects you belong to and your assigned access level.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Project</span>
                </button>
              </div>

              {projectsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{projectsError}</span>
                </div>
              )}

              {projectsLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                  Loading your projects...
                </div>
              ) : projects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">
                    No projects yet
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                    Create your first project to organize team members and
                    roles.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700"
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
                      onClick={() => openProject(project.id)}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-2xs transition hover:border-indigo-300 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                            {project.key}
                          </span>
                          <RoleBadge role={project.my_role} />
                        </div>

                        <h2 className="mt-3 flex items-center justify-between text-base font-semibold text-slate-900 group-hover:text-indigo-700">
                          <span className="truncate">{project.name}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-indigo-500" />
                        </h2>

                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {project.description || 'No description provided.'}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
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

          {activeTab === 'project-detail' && selectedProjectId !== null && (
            <ProjectDetailView
              key={selectedProjectId}
              projectId={selectedProjectId}
              currentUserId={user.id}
              onBack={() => setActiveTab('projects')}
              onProjectUpdated={handleProjectUpdated}
            />
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                    Welcome back, {user.full_name}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Here is an overview of your workspace projects and session
                    status.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleRefreshHealth()}
                    disabled={checkingHealth}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {checkingSession ? 'Verifying...' : 'Verify Session'}
                    </span>
                  </button>
                </div>
              </div>

              {sessionFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-2.5 text-sm text-indigo-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span>{sessionFeedback}</span>
                </div>
              )}

              <section
                aria-label="Workspace summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Projects
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <FolderKanban className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-slate-900">
                    {projects.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Active memberships
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Workspace
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Activity className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-slate-900">
                    {isHealthy ? 'Online' : healthError ? 'Offline' : 'Checking'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Service availability
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Session
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                      <KeyRound className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-slate-900">
                    Authenticated
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Signed in securely
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Account
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                      <UserCheck className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-slate-900">
                    {user.is_active ? 'Active' : 'Inactive'}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    Member #{user.id}
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Recent Projects
                      </h2>
                      <p className="text-xs text-slate-500">
                        Jump straight into a project workspace
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('projects')}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      View all
                    </button>
                  </div>

                  {projects.length === 0 ? (
                    <div className="p-6 text-sm text-slate-500">
                      You have no projects yet. Create one using the New Project
                      button above.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {projects.slice(0, 5).map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => openProject(proj.id)}
                          className="flex w-full items-center justify-between px-6 py-3.5 text-left transition hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-3">
                            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                              {proj.key}
                            </span>
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                {proj.name}
                              </p>
                              <p className="text-xs text-slate-500">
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
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                    <h2 className="text-base font-semibold text-slate-900">
                      Account Summary
                    </h2>
                    <dl className="mt-4 divide-y divide-slate-100 text-sm">
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-500">Name</dt>
                        <dd className="font-medium text-slate-900">
                          {user.full_name}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-500">Email</dt>
                        <dd className="font-medium text-slate-900">
                          {user.email}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-slate-500">Joined</dt>
                        <dd className="text-slate-700">
                          {new Date(user.created_at).toLocaleDateString()}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-100/60 p-5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <KanbanSquare className="h-3.5 w-3.5 text-slate-500" />
                      <span>Coming Soon</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      Issue boards, tickets, and team activity streams will
                      appear in the Planning section soon.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Account Profile
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Review your personal details and workspace membership.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                <div className="flex items-center gap-4 border-b border-slate-100 pb-6">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-sm">
                    {initials}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {user.full_name}
                    </h2>
                    <p className="text-sm text-slate-500">{user.email}</p>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Member ID
                    </dt>
                    <dd className="mt-1 font-mono text-sm text-slate-900">
                      #{user.id}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-emerald-700">
                      {user.is_active ? 'Active' : 'Inactive'}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Joined
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900">
                      {new Date(user.created_at).toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Session &amp; Security
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Manage your active sign-in session and keep your account
                  secure.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                <dl className="divide-y divide-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-sm">
                    <dt className="text-slate-500">Signed-in account</dt>
                    <dd className="font-medium text-slate-900">{user.email}</dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-sm">
                    <dt className="text-slate-500">Session status</dt>
                    <dd>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-sm">
                    <dt className="text-slate-500">Last verified</dt>
                    <dd className="text-slate-800">
                      {lastVerifiedAt ?? 'Verified on sign-in'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={handleVerifySession}
                    disabled={checkingSession}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {checkingSession ? 'Checking...' : 'Verify Session'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogoutClick}
                    disabled={loggingOut}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>
                      {loggingOut ? 'Signing out...' : 'Sign out'}
                    </span>
                  </button>
                </div>

                {sessionFeedback && (
                  <p className="mt-4 text-xs font-medium text-indigo-700">
                    {sessionFeedback}
                  </p>
                )}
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
