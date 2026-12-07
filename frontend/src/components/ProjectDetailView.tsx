import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Eye,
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
import { CreateTicketModal } from './CreateTicketModal'
import { RoleBadge } from './RoleBadge'
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from './TicketBadges'
import { TicketDetailModal } from './TicketDetailModal'

interface ProjectDetailViewProps {
  projectId: number
  currentUserId: number
  onBack: () => void
  onProjectUpdated: (project: Project) => void
}

const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,9}$/

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function ProjectDetailView({
  projectId,
  currentUserId,
  onBack,
  onProjectUpdated,
}: ProjectDetailViewProps) {
  const [project, setProject] = useState<Project | null>(null)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [section, setSection] = useState<'tickets' | 'members'>('tickets')
  const [showCreateTicket, setShowCreateTicket] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null)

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
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      projectsApi.get(projectId),
      projectsApi.listMembers(projectId),
      ticketsApi.list(projectId),
    ])
      .then(([projData, memberData, ticketData]) => {
        if (!active) return
        setProject(projData)
        setMembers(memberData)
        setTickets(ticketData)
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

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading project...</span>
        </div>
      </div>
    )
  }

  if (loadError || !project) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Projects</span>
        </button>

        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{loadError ?? 'Project not found.'}</span>
        </div>
      </div>
    )
  }

  const isAdmin = project.my_role === 'admin'
  const isViewer = project.my_role === 'viewer'
  const canEditTickets = project.my_role === 'admin' || project.my_role === 'member'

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
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Projects</span>
        </button>
      </div>

      {/* Project Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                {project.key}
              </span>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {project.name}
              </h1>
              <RoleBadge role={project.my_role} />
            </div>
            <p className="max-w-2xl text-sm text-slate-600">
              {project.description || 'No project description provided.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canEditTickets && (
              <button
                type="button"
                onClick={() => setShowCreateTicket(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700"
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Role permissions notice */}
        {isViewer && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <Eye className="h-4 w-4 shrink-0 text-slate-500" />
            <span>
              You have read-only viewer access. Creating or editing tickets,
              sub-tasks, and project settings is disabled.
            </span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setSection('tickets')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === 'tickets'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ListTodo className="h-3.5 w-3.5" />
            <span>Tickets</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                section === 'tickets'
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tickets.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('members')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === 'members'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Members</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                section === 'members'
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-600'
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
            className="mt-5 space-y-4 border-t border-slate-100 pt-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="edit-project-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Project Name
                </label>
                <input
                  id="edit-project-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-project-key"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Key
                </label>
                <input
                  id="edit-project-key"
                  type="text"
                  maxLength={10}
                  value={editKey}
                  onChange={(e) => setEditKey(e.target.value.toUpperCase())}
                  className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-project-description"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Description
              </label>
              <textarea
                id="edit-project-description"
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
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
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProject}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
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
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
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

      {/* Tickets Tab */}
      {section === 'tickets' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tickets
              </h2>
              <p className="text-xs text-slate-500">
                Select any ticket to inspect, update status, or manage
                sub-tasks.
              </p>
            </div>
            {canEditTickets && (
              <button
                type="button"
                onClick={() => setShowCreateTicket(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Ticket</span>
              </button>
            )}
          </div>

          {tickets.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                <ListTodo className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                No tickets in {project.key} yet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {canEditTickets
                  ? 'Create a ticket to start tracking work.'
                  : 'Tickets created by project members will appear here.'}
              </p>
              {canEditTickets && (
                <button
                  type="button"
                  onClick={() => setShowCreateTicket(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Ticket</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {tickets.map((ticket) => {
                const doneSubtasks = ticket.subtasks.filter(
                  (s) => s.is_done,
                ).length
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => setSelectedTicket(ticket)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {ticket.key}
                        </span>
                        <TicketTypeBadge type={ticket.type} />
                        <span className="truncate text-sm font-medium text-slate-900">
                          {ticket.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          Assignee:{' '}
                          <span className="font-medium text-slate-700">
                            {ticket.assignee?.full_name ?? 'Unassigned'}
                          </span>
                        </span>
                        {ticket.subtasks.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <CheckSquare className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {doneSubtasks}/{ticket.subtasks.length}
                            </span>
                          </span>
                        )}
                        {ticket.due_date && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>{ticket.due_date}</span>
                          </span>
                        )}
                        {ticket.labels.map((label) => (
                          <span
                            key={label}
                            className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <TicketPriorityBadge priority={ticket.priority} />
                      <TicketStatusBadge status={ticket.status} />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Members Tab */}
      {section === 'members' && (
        <div className="space-y-6">
          {isAdmin && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Add Project Member
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add an existing LaneBoard user by email or user ID.
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setLookupMode('email')
                      setMemberInput('')
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      lookupMode === 'email'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-700'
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
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-700'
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
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                />
                <select
                  value={newMemberRole}
                  onChange={(e) =>
                    setNewMemberRole(e.target.value as ProjectRole)
                  }
                  aria-label="Member role"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                >
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  disabled={addingMember}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-60"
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

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Project Members
                </h2>
                <p className="text-xs text-slate-500">
                  {members.length}{' '}
                  {members.length === 1 ? 'member' : 'members'} in {project.key}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {members.map((member) => {
                const isBusy = busyUserId === member.user_id
                const isSelf = member.user_id === currentUserId

                return (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                        {getInitials(member.full_name)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {member.full_name}
                          </span>
                          {isSelf && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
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
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 disabled:opacity-50"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50"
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
            setTickets((prev) => [created, ...prev])
            setShowCreateTicket(false)
            setSection('tickets')
            setSelectedTicket(created)
          }}
        />
      )}

      {selectedTicket && (
        <TicketDetailModal
          key={selectedTicket.id}
          ticket={selectedTicket}
          projectId={project.id}
          myRole={project.my_role}
          members={members}
          onClose={() => setSelectedTicket(null)}
          onUpdated={(updated) => {
            setTickets((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t)),
            )
            setSelectedTicket(updated)
          }}
          onDeleted={(deletedId) => {
            setTickets((prev) => prev.filter((t) => t.id !== deletedId))
            setSelectedTicket(null)
            setActionSuccess('Ticket deleted.')
          }}
        />
      )}
    </div>
  )
}
