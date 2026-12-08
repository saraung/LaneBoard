import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  KanbanSquare,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, projectsApi, ticketsApi } from '../api/client'
import type {
  Project,
  ProjectMember,
  ProjectRole,
} from '../types/projects'
import type { Ticket } from '../types/tickets'
import type { ProjectViewTab } from '../utils/router'
import { CreateTicketModal } from './CreateTicketModal'
import { KanbanBoardView } from './KanbanBoardView'
import { RoleBadge } from './RoleBadge'
import { TicketListView } from './TicketListView'

interface ProjectDetailViewProps {
  projectId: number
  currentUserId: number
  section: ProjectViewTab
  onSectionChange: (nextSection: ProjectViewTab) => void
  onBack: () => void
  onProjectUpdated: (project: Project) => void
  onOpenTicket: (projectKey: string, ticketKey: string, fromView: ProjectViewTab) => void
  bannerMessage?: string | null
}

const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,9}$/

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function ProjectDetailSkeleton({ section }: { section: ProjectViewTab }) {
  return (
    <div aria-busy="true" aria-label="Loading project" className="space-y-6">
      <div className="h-6 w-32 animate-pulse rounded-lg bg-[#EFE8DF]" />

      {/* Project Header Skeleton */}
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

      {/* Section Content Skeleton */}
      {section === 'board' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E7E0D6] bg-white px-4 py-3 shadow-2xs">
            <div className="flex flex-wrap gap-2.5">
              <div className="h-8 w-56 animate-pulse rounded-xl bg-[#F3EDE4]" />
              <div className="h-8 w-28 animate-pulse rounded-xl bg-[#F3EDE4]" />
              <div className="h-8 w-24 animate-pulse rounded-xl bg-[#F3EDE4]" />
            </div>
            <div className="h-4 w-20 animate-pulse rounded bg-[#EFE8DF]" />
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {[
              'border-t-[#9C8E83]',
              'border-t-[#3B6E8C]',
              'border-t-amber-500',
              'border-t-emerald-600',
            ].map((accent, idx) => (
              <div
                key={idx}
                className={`min-h-[400px] animate-pulse rounded-2xl border border-[#E7E0D6] border-t-4 ${accent} bg-[#F3EDE4]/70 p-4`}
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="h-4 w-24 rounded bg-[#E7E0D6]" />
                  <div className="h-5 w-7 rounded-full bg-white" />
                </div>
                <div className="space-y-3">
                  {[0, 1, 2].map((card) => (
                    <div
                      key={card}
                      className="rounded-xl border border-[#E7E0D6] bg-white p-3.5"
                    >
                      <div className="flex justify-between">
                        <div className="h-4 w-14 rounded bg-[#E7E0D6]" />
                        <div className="h-4 w-20 rounded bg-[#F3EDE4]" />
                      </div>
                      <div className="mt-3 h-3.5 w-full rounded bg-[#EFE8DF]" />
                      <div className="mt-1.5 h-3.5 w-2/3 rounded bg-[#F3EDE4]" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'list' && (
        <div className="animate-pulse space-y-4">
          <div className="h-28 rounded-2xl border border-[#E7E0D6] bg-white p-4" />
          <div className="overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white">
            <div className="h-10 bg-[#F3EDE4]/70" />
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="flex items-center gap-4 border-t border-[#F3EDE4] px-4 py-3.5"
              >
                <div className="h-5 w-14 rounded bg-[#E7E0D6]" />
                <div className="h-4 flex-1 rounded bg-[#EFE8DF]" />
                <div className="h-5 w-14 rounded bg-[#F3EDE4]" />
                <div className="h-5 w-16 rounded bg-[#F3EDE4]" />
                <div className="h-5 w-20 rounded-full bg-[#F3EDE4]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'members' && (
        <div className="animate-pulse space-y-6">
          <div className="h-32 rounded-2xl border border-[#E7E0D6] bg-white p-6" />
          <div className="overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between border-t border-[#F3EDE4] px-6 py-4 first:border-t-0"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-[#FDF1ED]" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-32 rounded bg-[#EFE8DF]" />
                    <div className="h-3 w-44 rounded bg-[#F3EDE4]" />
                  </div>
                </div>
                <div className="h-7 w-24 rounded-lg bg-[#F3EDE4]" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function ProjectDetailView({
  projectId,
  currentUserId,
  section,
  onSectionChange,
  onBack,
  onProjectUpdated,
  onOpenTicket,
  bannerMessage,
}: ProjectDetailViewProps) {
  const [project, setProject] = useState<Project | null>(null)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [boardTickets, setBoardTickets] = useState<Ticket[]>([])
  const [totalTicketCount, setTotalTicketCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [listRefreshNonce, setListRefreshNonce] = useState(0)
  const [showCreateTicket, setShowCreateTicket] = useState(false)

  // Admin: edit project state
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editKey, setEditKey] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingProject, setSavingProject] = useState(false)

  // Admin: add member state
  const [lookupMode, setLookupMode] = useState<'email' | 'user_id'>('email')
  const [memberInput, setMemberInput] = useState('')
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('member')
  const [addingMember, setAddingMember] = useState(false)

  // Shared action feedback
  const [busyUserId, setBusyUserId] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(
    bannerMessage ?? null,
  )

  useEffect(() => {
    let active = true
    Promise.all([
      projectsApi.get(projectId),
      projectsApi.listMembers(projectId),
      ticketsApi.list(projectId, { page: 1, page_size: 200 }),
    ])
      .then(([projData, memberData, ticketPage]) => {
        if (!active) return
        setProject(projData)
        setMembers(memberData)
        setBoardTickets(ticketPage.items)
        setTotalTicketCount(ticketPage.total)
        setEditName(projData.name)
        setEditKey(projData.key)
        setEditDescription(projData.description)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof ApiError ? err.detail : 'Unable to load project.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [projectId])

  async function refreshBoardTickets() {
    try {
      const ticketPage = await ticketsApi.list(projectId, {
        page: 1,
        page_size: 200,
      })
      setBoardTickets(ticketPage.items)
      setTotalTicketCount(ticketPage.total)
      setListRefreshNonce((n) => n + 1)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.detail : 'Could not refresh tickets.',
      )
    }
  }

  if (loading) {
    return <ProjectDetailSkeleton section={section} />
  }

  if (loadError || !project) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6259] hover:text-[#231A16]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Projects</span>
        </button>

        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{loadError ?? 'Project not found.'}</span>
        </div>
      </div>
    )
  }

  const isAdmin = project.my_role === 'admin'
  const isViewer = project.my_role === 'viewer'
  const canEditTickets =
    project.my_role === 'admin' || project.my_role === 'member'

  async function handleSaveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!project) return
    setActionError(null)
    setActionSuccess(null)

    const cleanName = editName.trim()
    const cleanKey = editKey.trim().toUpperCase()

    if (!cleanName) {
      setActionError('Project name cannot be empty.')
      return
    }
    if (!PROJECT_KEY_REGEX.test(cleanKey)) {
      setActionError(
        'Project key must be 2-10 uppercase letters or numbers starting with a letter.',
      )
      return
    }

    setSavingProject(true)
    try {
      const updated = await projectsApi.update(project.id, {
        name: cleanName,
        key: cleanKey,
        description: editDescription.trim(),
      })
      setProject(updated)
      onProjectUpdated(updated)
      setEditing(false)
      setActionSuccess('Project details updated.')
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.detail : 'Failed to update project.',
      )
    } finally {
      setSavingProject(false)
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!project) return
    setActionError(null)
    setActionSuccess(null)

    const raw = memberInput.trim()
    if (!raw) {
      setActionError(
        lookupMode === 'email'
          ? 'Enter a user email address.'
          : 'Enter a numeric user ID.',
      )
      return
    }

    const payload =
      lookupMode === 'email'
        ? { email: raw, role: newMemberRole }
        : { user_id: Number(raw), role: newMemberRole }

    if (
      lookupMode === 'user_id' &&
      (!Number.isInteger(payload.user_id) || (payload.user_id ?? 0) <= 0)
    ) {
      setActionError('User ID must be a positive whole number.')
      return
    }

    setAddingMember(true)
    try {
      const added = await projectsApi.addMember(project.id, payload)
      setMembers((prev) => [...prev, added])
      const updatedProject = {
        ...project,
        member_count: project.member_count + 1,
      }
      setProject(updatedProject)
      onProjectUpdated(updatedProject)
      setMemberInput('')
      setActionSuccess(`Added ${added.full_name} as ${added.role}.`)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.detail : 'Could not add project member.',
      )
    } finally {
      setAddingMember(false)
    }
  }

  async function handleRoleChange(userId: number, nextRole: ProjectRole) {
    if (!project) return
    setActionError(null)
    setActionSuccess(null)
    setBusyUserId(userId)

    try {
      const updatedMember = await projectsApi.updateMemberRole(
        project.id,
        userId,
        nextRole,
      )
      setMembers((prev) =>
        prev.map((m) => (m.user_id === userId ? updatedMember : m)),
      )

      if (userId === currentUserId) {
        const refreshedProject = await projectsApi.get(project.id)
        setProject(refreshedProject)
        onProjectUpdated(refreshedProject)
      }
      setActionSuccess(
        `Updated ${updatedMember.full_name}'s role to ${updatedMember.role}.`,
      )
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.detail : 'Could not update member role.',
      )
    } finally {
      setBusyUserId(null)
    }
  }

  async function handleRemoveMember(member: ProjectMember) {
    if (!project) return
    setActionError(null)
    setActionSuccess(null)
    setBusyUserId(member.user_id)

    try {
      await projectsApi.removeMember(project.id, member.user_id)
      setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id))
      const updatedProject = {
        ...project,
        member_count: Math.max(0, project.member_count - 1),
      }
      setProject(updatedProject)
      onProjectUpdated(updatedProject)
      setActionSuccess(`Removed ${member.full_name} from the project.`)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.detail : 'Could not remove member.',
      )
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Projects</span>
        </button>
      </div>

      {/* Project Header Card */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-[#231A16] px-2.5 py-1 font-mono text-xs font-semibold text-white">
                {project.key}
              </span>
              <h1 className="text-2xl font-semibold tracking-tight text-[#231A16]">
                {project.name}
              </h1>
              <RoleBadge role={project.my_role} />
            </div>
            <p className="max-w-2xl text-sm text-[#6E6259]">
              {project.description || 'No project description provided.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canEditTickets && (
              <button
                type="button"
                onClick={() => setShowCreateTicket(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Ticket</span>
              </button>
            )}
            {isAdmin && !editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(true)
                  setActionError(null)
                  setActionSuccess(null)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#231A16] shadow-2xs transition hover:bg-[#FAF7F2]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Role permissions notice */}
        {isViewer && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#6E6259]">
            <Eye className="h-4 w-4 shrink-0 text-[#6E6259]" />
            <span>
              You have read-only viewer access. Creating or editing tickets,
              sub-tasks, comments, and project settings is disabled.
            </span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#F3EDE4] pt-4">
          <button
            type="button"
            onClick={() => onSectionChange('board')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === 'board'
                ? 'bg-[#231A16] text-white'
                : 'text-[#6E6259] hover:bg-[#F3EDE4]'
            }`}
          >
            <KanbanSquare className="h-3.5 w-3.5" />
            <span>Board</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                section === 'board'
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F3EDE4] text-[#6E6259]'
              }`}
            >
              {totalTicketCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSectionChange('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === 'list'
                ? 'bg-[#231A16] text-white'
                : 'text-[#6E6259] hover:bg-[#F3EDE4]'
            }`}
          >
            <ListTodo className="h-3.5 w-3.5" />
            <span>List</span>
          </button>

          <button
            type="button"
            onClick={() => onSectionChange('members')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === 'members'
                ? 'bg-[#231A16] text-white'
                : 'text-[#6E6259] hover:bg-[#F3EDE4]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Members</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                section === 'members'
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F3EDE4] text-[#6E6259]'
              }`}
            >
              {members.length}
            </span>
          </button>
        </div>

        {/* Inline Edit Form (Admin only) */}
        {isAdmin && editing && (
          <form
            onSubmit={handleSaveProject}
            className="mt-5 space-y-4 border-t border-[#F3EDE4] pt-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="edit-project-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Project Name
                </label>
                <input
                  id="edit-project-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-project-key"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Key
                </label>
                <input
                  id="edit-project-key"
                  type="text"
                  maxLength={10}
                  value={editKey}
                  onChange={(e) => setEditKey(e.target.value.toUpperCase())}
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 font-mono text-sm uppercase text-[#231A16] outline-none focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-project-description"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Description
              </label>
              <textarea
                id="edit-project-description"
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false)
                  setEditName(project.name)
                  setEditKey(project.key)
                  setEditDescription(project.description)
                }}
                className="rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#231A16] hover:bg-[#FAF7F2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProject}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A84830] disabled:opacity-60"
              >
                {savingProject && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>{savingProject ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Feedback Alerts */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Kanban Board Tab */}
      {section === 'board' && (
        <KanbanBoardView
          projectId={project.id}
          currentUserId={currentUserId}
          tickets={boardTickets}
          canEdit={canEditTickets}
          onTicketUpdated={(updated) => {
            setBoardTickets((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t)),
            )
            setListRefreshNonce((n) => n + 1)
          }}
          onRefreshRequested={() => void refreshBoardTickets()}
          onSelectTicket={(t) => onOpenTicket(project.key, t.key, 'board')}
        />
      )}

      {/* Filterable & Paginated List Tab */}
      {section === 'list' && (
        <TicketListView
          projectId={project.id}
          members={members}
          refreshNonce={listRefreshNonce}
          onSelectTicket={(t) => onOpenTicket(project.key, t.key, 'list')}
        />
      )}

      {/* Members Tab */}
      {section === 'members' && (
        <div className="space-y-6">
          {isAdmin && (
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#231A16]">
                    Add Project Member
                  </h2>
                  <p className="text-xs text-[#6E6259]">
                    Add an existing LaneBoard user by email or user ID.
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupMode('email')
                      setMemberInput('')
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      lookupMode === 'email'
                        ? 'bg-white text-[#231A16] shadow-2xs'
                        : 'text-[#6E6259] hover:text-[#231A16]'
                    }`}
                  >
                    By Email
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLookupMode('user_id')
                      setMemberInput('')
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      lookupMode === 'user_id'
                        ? 'bg-white text-[#231A16] shadow-2xs'
                        : 'text-[#6E6259] hover:text-[#231A16]'
                    }`}
                  >
                    By User ID
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleAddMember}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type={lookupMode === 'email' ? 'email' : 'number'}
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder={
                    lookupMode === 'email'
                      ? 'teammate@company.com'
                      : 'User ID (e.g. 2)'
                  }
                  aria-label={
                    lookupMode === 'email' ? 'Member email' : 'Member user ID'
                  }
                  className="flex-1 rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
                />
                <select
                  value={newMemberRole}
                  onChange={(e) =>
                    setNewMemberRole(e.target.value as ProjectRole)
                  }
                  aria-label="Member role"
                  className="rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
                >
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  disabled={addingMember}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830] disabled:opacity-60"
                >
                  {addingMember ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  <span>{addingMember ? 'Adding...' : 'Add Member'}</span>
                </button>
              </form>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-[#F3EDE4] px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-[#231A16]">
                  Project Members
                </h2>
                <p className="text-xs text-[#6E6259]">
                  {members.length}{' '}
                  {members.length === 1 ? 'member' : 'members'} in {project.key}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#F3EDE4]">
              {members.map((member) => {
                const isBusy = busyUserId === member.user_id
                const isSelf = member.user_id === currentUserId

                return (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FDF1ED] text-xs font-semibold text-[#9E3F28]">
                        {getInitials(member.full_name)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#231A16]">
                            {member.full_name}
                          </span>
                          {isSelf && (
                            <span className="rounded-md bg-[#F3EDE4] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6259]">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6E6259]">
                          {member.email} &middot; ID #{member.user_id}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {isAdmin ? (
                        <>
                          <select
                            value={member.role}
                            disabled={isBusy}
                            aria-label={`Role for ${member.full_name}`}
                            onChange={(e) =>
                              void handleRoleChange(
                                member.user_id,
                                e.target.value as ProjectRole,
                              )
                            }
                            className="rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none focus:border-[#C2593F] disabled:opacity-50"
                          >
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </select>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRemoveMember(member)}
                            aria-label={`Remove ${member.full_name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Remove</span>
                          </button>
                        </>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {showCreateTicket && (
        <CreateTicketModal
          projectId={project.id}
          projectKey={project.key}
          members={members}
          onClose={() => setShowCreateTicket(false)}
          onCreated={(created) => {
            setBoardTickets((prev) => [created, ...prev])
            setTotalTicketCount((c) => c + 1)
            setListRefreshNonce((n) => n + 1)
            setShowCreateTicket(false)
            onOpenTicket(project.key, created.key, section)
          }}
        />
      )}
    </div>
  )
}
