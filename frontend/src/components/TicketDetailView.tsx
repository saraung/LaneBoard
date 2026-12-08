import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, projectsApi, ticketsApi } from '../api/client'
import type { Project, ProjectMember } from '../types/projects'
import type {
  ActivityLog,
  Subtask,
  Ticket,
  TicketComment,
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../types/tickets'
import { RoleBadge } from './RoleBadge'
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from './TicketBadges'

interface TicketDetailViewProps {
  project: Project
  ticketKey: string
  currentUserId: number
  onBackToProject: () => void
  onDeleted: () => void
}

const ALL_STATUSES: TicketStatus[] = [
  'To Do',
  'In Progress',
  'In Review',
  'Done',
]

function TicketDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading ticket" className="space-y-6">
      {/* Top Navigation & Actions Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-28 animate-pulse rounded-xl bg-[#E7E0D6]" />
          <div className="h-4 w-32 animate-pulse rounded bg-[#EFE8DF]" />
        </div>
        <div className="h-8 w-24 animate-pulse rounded-xl bg-[#EFE8DF]" />
      </div>

      {/* Two-Column Body Skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="flex items-center gap-2">
              <div className="h-6 w-16 rounded-lg bg-[#E7E0D6]" />
              <div className="h-5 w-20 rounded-full bg-[#F3EDE4]" />
            </div>
            <div className="mt-4 h-7 w-3/4 rounded-lg bg-[#EFE8DF]" />
            <div className="mt-5 space-y-2.5">
              <div className="h-3.5 w-full rounded bg-[#F3EDE4]" />
              <div className="h-3.5 w-11/12 rounded bg-[#F3EDE4]" />
              <div className="h-3.5 w-2/3 rounded bg-[#F3EDE4]" />
            </div>
          </div>

          <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="h-5 w-28 rounded bg-[#EFE8DF]" />
              <div className="h-4 w-12 rounded bg-[#F3EDE4]" />
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="h-10 rounded-xl bg-[#FAF7F2]" />
              <div className="h-10 rounded-xl bg-[#FAF7F2]" />
            </div>
          </div>

          <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="h-5 w-24 rounded bg-[#EFE8DF]" />
            <div className="mt-4 space-y-3">
              <div className="h-20 rounded-xl bg-[#FAF7F2]" />
              <div className="h-20 rounded-xl bg-[#FAF7F2]" />
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="h-5 w-24 rounded bg-[#EFE8DF]" />
            <div className="mt-5 space-y-4">
              {[0, 1, 2, 3, 4, 5].map((field) => (
                <div key={field} className="space-y-1.5">
                  <div className="h-3 w-20 rounded bg-[#F3EDE4]" />
                  <div className="h-9 rounded-xl bg-[#FAF7F2]" />
                </div>
              ))}
            </div>
            <div className="mt-6 h-10 rounded-xl bg-[#E9B8AB]/60" />
          </div>

          <div className="animate-pulse rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="h-5 w-32 rounded bg-[#EFE8DF]" />
            <div className="mt-4 space-y-3">
              <div className="h-14 rounded-xl bg-[#FAF7F2]" />
              <div className="h-14 rounded-xl bg-[#FAF7F2]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function TicketDetailView({
  project,
  ticketKey,
  currentUserId,
  onBackToProject,
  onDeleted,
}: TicketDetailViewProps) {
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [comments, setComments] = useState<TicketComment[]>([])
  const [activity, setActivity] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<TicketType>('Task')
  const [priority, setPriority] = useState<TicketPriority>('Medium')
  const [status, setStatus] = useState<TicketStatus>('To Do')
  const [assigneeId, setAssigneeId] = useState('')
  const [labelsInput, setLabelsInput] = useState('')
  const [dueDate, setDueDate] = useState('')

  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [busySubtaskId, setBusySubtaskId] = useState<number | null>(null)

  const [newCommentBody, setNewCommentBody] = useState('')
  const [addingComment, setAddingComment] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null)
  const [editingCommentBody, setEditingCommentBody] = useState('')
  const [busyCommentId, setBusyCommentId] = useState<number | null>(null)

  const [saving, setSaving] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isConflictError, setIsConflictError] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  const canEdit = project.my_role === 'admin' || project.my_role === 'member'
  const isAdmin = project.my_role === 'admin'
  const isViewer = project.my_role === 'viewer'

  function applyTicketFields(fresh: Ticket) {
    setTicket(fresh)
    setTitle(fresh.title)
    setDescription(fresh.description)
    setType(fresh.type)
    setPriority(fresh.priority)
    setStatus(fresh.status)
    setAssigneeId(fresh.assignee_id ? String(fresh.assignee_id) : '')
    setLabelsInput(fresh.labels.join(', '))
    setDueDate(fresh.due_date ?? '')
  }

  useEffect(() => {
    let active = true
    Promise.all([
      ticketsApi.getByKey(project.id, ticketKey),
      projectsApi.listMembers(project.id),
    ])
      .then(async ([loadedTicket, loadedMembers]) => {
        if (!active) return
        applyTicketFields(loadedTicket)
        setMembers(loadedMembers)
        setLoadError(null)

        const [commentList, activityList] = await Promise.all([
          ticketsApi.listComments(project.id, loadedTicket.id),
          ticketsApi.listActivity(project.id, loadedTicket.id),
        ])
        if (!active) return
        setComments(commentList)
        setActivity(activityList)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof ApiError ? err.detail : 'Unable to load ticket.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [project.id, ticketKey])

  async function refreshActivity(ticketId: number) {
    try {
      const logs = await ticketsApi.listActivity(project.id, ticketId)
      setActivity(logs)
    } catch {
      // Non-critical refresh failure; main state remains intact.
    }
  }

  async function handleReloadLatest() {
    if (!ticket) return
    setReloading(true)
    setError(null)
    setIsConflictError(false)
    setSuccess(null)
    try {
      const [fresh, commentList, activityList] = await Promise.all([
        ticketsApi.getByKey(project.id, ticketKey),
        ticketsApi.listComments(project.id, ticket.id),
        ticketsApi.listActivity(project.id, ticket.id),
      ])
      applyTicketFields(fresh)
      setComments(commentList)
      setActivity(activityList)
      setSuccess(`Reloaded latest ticket (v${fresh.version}).`)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not reload ticket.',
      )
    } finally {
      setReloading(false)
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || !ticket) return
    setError(null)
    setIsConflictError(false)
    setSuccess(null)

    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Ticket title cannot be empty.')
      return
    }

    const labels = labelsInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    setSaving(true)
    try {
      const updated = await ticketsApi.update(project.id, ticket.id, {
        version: ticket.version,
        title: cleanTitle,
        description: description.trim(),
        type,
        priority,
        status,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        labels,
        due_date: dueDate || null,
      })
      applyTicketFields(updated)
      await refreshActivity(updated.id)
      setSuccess(`Saved changes (v${updated.version}).`)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail)
        setIsConflictError(err.status === 409)
      } else {
        setError('Could not update ticket.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleAddSubtask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || !ticket) return
    const clean = newSubtaskTitle.trim()
    if (!clean) return

    setError(null)
    setIsConflictError(false)
    setAddingSubtask(true)
    try {
      const created = await ticketsApi.createSubtask(
        project.id,
        ticket.id,
        clean,
      )
      setTicket({
        ...ticket,
        subtasks: [...ticket.subtasks, created],
      })
      setNewSubtaskTitle('')
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not add sub-task.',
      )
    } finally {
      setAddingSubtask(false)
    }
  }

  async function handleToggleSubtask(subtask: Subtask) {
    if (!canEdit || !ticket) return
    setError(null)
    setIsConflictError(false)
    setBusySubtaskId(subtask.id)
    try {
      const updated = await ticketsApi.updateSubtask(
        project.id,
        ticket.id,
        subtask.id,
        { is_done: !subtask.is_done },
      )
      setTicket({
        ...ticket,
        subtasks: ticket.subtasks.map((s) =>
          s.id === subtask.id ? updated : s,
        ),
      })
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not update sub-task.',
      )
    } finally {
      setBusySubtaskId(null)
    }
  }

  async function handleDeleteSubtask(subtaskId: number) {
    if (!canEdit || !ticket) return
    setError(null)
    setIsConflictError(false)
    setBusySubtaskId(subtaskId)
    try {
      await ticketsApi.deleteSubtask(project.id, ticket.id, subtaskId)
      setTicket({
        ...ticket,
        subtasks: ticket.subtasks.filter((s) => s.id !== subtaskId),
      })
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not delete sub-task.',
      )
    } finally {
      setBusySubtaskId(null)
    }
  }

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || !ticket) return
    const clean = newCommentBody.trim()
    if (!clean) return

    setError(null)
    setIsConflictError(false)
    setAddingComment(true)
    try {
      const created = await ticketsApi.createComment(
        project.id,
        ticket.id,
        clean,
      )
      setComments((prev) => [...prev, created])
      setNewCommentBody('')
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not add comment.',
      )
    } finally {
      setAddingComment(false)
    }
  }

  async function handleSaveComment(commentId: number) {
    if (!canEdit || !ticket) return
    const clean = editingCommentBody.trim()
    if (!clean) {
      setError('Comment body cannot be empty.')
      return
    }

    setError(null)
    setBusyCommentId(commentId)
    try {
      const updated = await ticketsApi.updateComment(
        project.id,
        ticket.id,
        commentId,
        clean,
      )
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? updated : c)),
      )
      setEditingCommentId(null)
      setEditingCommentBody('')
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not update comment.',
      )
    } finally {
      setBusyCommentId(null)
    }
  }

  async function handleDeleteComment(commentId: number) {
    if (!canEdit || !ticket) return
    setError(null)
    setBusyCommentId(commentId)
    try {
      await ticketsApi.deleteComment(project.id, ticket.id, commentId)
      setComments((prev) => prev.filter((c) => c.id !== commentId))
      await refreshActivity(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not delete comment.',
      )
    } finally {
      setBusyCommentId(null)
    }
  }

  async function handleDeleteTicket() {
    if (!isAdmin || !ticket) return
    setError(null)
    setDeleting(true)
    try {
      await ticketsApi.remove(project.id, ticket.id)
      onDeleted()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not delete ticket.',
      )
      setDeleting(false)
    }
  }

  if (loading) {
    return <TicketDetailSkeleton />
  }

  if (loadError || !ticket) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBackToProject}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to {project.name}</span>
        </button>

        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{loadError ?? 'Ticket not found.'}</span>
        </div>
      </div>
    )
  }

  const doneCount = ticket.subtasks.filter((s) => s.is_done).length
  const totalSubtasks = ticket.subtasks.length
  const progressPct =
    totalSubtasks === 0 ? 0 : Math.round((doneCount / totalSubtasks) * 100)
  const parsedLabels = labelsInput
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  return (
    <div className="space-y-6">
      {/* Top Navigation & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToProject}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#231A16] shadow-2xs transition hover:bg-[#F3EDE4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {project.key}</span>
          </button>
          <span className="text-xs text-[#9C8E83]">&middot;</span>
          <span className="text-xs font-medium text-[#6E6259]">
            {project.name}
          </span>
          <RoleBadge role={project.my_role} />
        </div>

        <button
          type="button"
          onClick={() => void handleReloadLatest()}
          disabled={reloading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#231A16] shadow-2xs transition hover:bg-[#F3EDE4] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`}
          />
          <span>Reload</span>
        </button>
      </div>

      {isViewer && (
        <div className="flex items-center gap-2 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2.5 text-xs text-[#6E6259] shadow-2xs">
          <Eye className="h-4 w-4 shrink-0 text-[#6E6259]" />
          <span>
            You have read-only viewer access on this project. Editing tickets,
            sub-tasks, and comments is disabled.
          </span>
        </div>
      )}

      {/* Banners for Errors & Save Confirmations */}
      {error && (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            isConflictError
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {isConflictError && (
            <button
              type="button"
              onClick={() => void handleReloadLatest()}
              disabled={reloading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Reload Latest</span>
            </button>
          )}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Two-Column Full-Page Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Key, Editable Title, Description, Sub-tasks, Comments */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#231A16] px-2.5 py-1 font-mono text-xs font-semibold text-white">
                {ticket.key}
              </span>
              <TicketTypeBadge type={ticket.type} />
              <TicketPriorityBadge priority={ticket.priority} />
              <TicketStatusBadge status={ticket.status} />
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="ticket-detail-title"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Title
                </label>
                <input
                  id="ticket-detail-title"
                  form="ticket-edit-form"
                  type="text"
                  disabled={!canEdit}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2.5 text-lg font-semibold text-[#231A16] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15 disabled:bg-[#FAF7F2] disabled:text-[#4A3E37]"
                />
              </div>

              <div>
                <label
                  htmlFor="ticket-detail-description"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Description
                </label>
                <textarea
                  id="ticket-detail-description"
                  form="ticket-edit-form"
                  rows={5}
                  disabled={!canEdit}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add acceptance criteria, reproduction steps, or context..."
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2.5 text-sm leading-relaxed text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15 disabled:bg-[#FAF7F2] disabled:text-[#4A3E37]"
                />
              </div>
            </div>
          </section>

          {/* Sub-tasks Checklist */}
          <section className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#231A16]">
                Sub-tasks
              </h2>
              <span className="text-xs font-medium text-[#6E6259]">
                {doneCount} / {totalSubtasks} completed
              </span>
            </div>

            {totalSubtasks > 0 && (
              <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#F3EDE4]">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {totalSubtasks === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3 text-xs text-[#6E6259]">
                No sub-tasks yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {ticket.subtasks.map((subtask) => {
                  const busy = busySubtaskId === subtask.id
                  return (
                    <li
                      key={subtask.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2.5"
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          checked={subtask.is_done}
                          disabled={!canEdit || busy}
                          onChange={() => void handleToggleSubtask(subtask)}
                          className="h-4 w-4 rounded border-[#D4C9BA] accent-[#C2593F]"
                        />
                        <span
                          className={
                            subtask.is_done
                              ? 'text-[#9C8E83] line-through'
                              : 'text-[#231A16]'
                          }
                        >
                          {subtask.title}
                        </span>
                      </label>

                      {canEdit && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteSubtask(subtask.id)}
                          aria-label={`Delete sub-task ${subtask.title}`}
                          className="rounded p-1 text-[#9C8E83] transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {canEdit && (
              <form onSubmit={handleAddSubtask} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add a sub-task..."
                  aria-label="New sub-task title"
                  className="flex-1 rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
                />
                <button
                  type="submit"
                  disabled={addingSubtask || !newSubtaskTitle.trim()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs font-semibold text-[#231A16] hover:bg-[#F3EDE4] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </form>
            )}
          </section>

          {/* Comments Section */}
          <section className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#6E6259]" />
                <h2 className="text-base font-semibold text-[#231A16]">
                  Comments
                </h2>
              </div>
              <span className="rounded-md bg-[#F3EDE4] px-2 py-0.5 text-xs font-semibold text-[#6E6259]">
                {comments.length}
              </span>
            </div>

            {comments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3 text-xs text-[#6E6259]">
                No comments yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {comments.map((comment) => {
                  const isAuthor = comment.author_id === currentUserId
                  const isEditingThis = editingCommentId === comment.id
                  const isBusy = busyCommentId === comment.id
                  const wasEdited = comment.updated_at !== comment.created_at

                  return (
                    <li
                      key={comment.id}
                      className="rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FDF1ED] text-[11px] font-semibold text-[#9E3F28] ring-1 ring-[#E9B8AB]">
                            {getInitials(comment.author.full_name)}
                          </span>
                          <div>
                            <p className="text-xs font-semibold text-[#231A16]">
                              {comment.author.full_name}
                            </p>
                            <p className="text-[11px] text-[#6E6259]">
                              {new Date(comment.created_at).toLocaleString()}
                              {wasEdited && ' (edited)'}
                            </p>
                          </div>
                        </div>

                        {canEdit && isAuthor && !isEditingThis && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingCommentId(comment.id)
                                setEditingCommentBody(comment.body)
                              }}
                              aria-label="Edit comment"
                              className="rounded p-1 text-[#6E6259] hover:bg-[#E7E0D6]/60 hover:text-[#231A16]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleDeleteComment(comment.id)
                              }
                              aria-label="Delete comment"
                              className="rounded p-1 text-[#6E6259] hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditingThis ? (
                        <div className="mt-3 space-y-2">
                          <textarea
                            rows={2}
                            value={editingCommentBody}
                            onChange={(e) =>
                              setEditingCommentBody(e.target.value)
                            }
                            className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(null)
                                setEditingCommentBody('')
                              }}
                              className="rounded-lg border border-[#E7E0D6] bg-white px-3 py-1 text-xs font-medium text-[#231A16] hover:bg-[#F3EDE4]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveComment(comment.id)}
                              className="rounded-lg bg-[#C2593F] px-3 py-1 text-xs font-semibold text-white hover:bg-[#A84830] disabled:opacity-60"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2.5 whitespace-pre-wrap text-sm text-[#231A16]">
                          {comment.body}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {canEdit && (
              <form onSubmit={handleAddComment} className="mt-4 space-y-2">
                <textarea
                  rows={3}
                  value={newCommentBody}
                  onChange={(e) => setNewCommentBody(e.target.value)}
                  placeholder="Write a comment..."
                  aria-label="New comment"
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingComment || !newCommentBody.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#231A16] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A2D27] disabled:opacity-50"
                  >
                    {addingComment && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Post Comment</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Right Column: Metadata, Actions, and Chronological Activity History */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="mb-4 flex items-center justify-between border-b border-[#F3EDE4] pb-3">
              <h2 className="text-sm font-semibold text-[#231A16]">Details</h2>
              <span className="rounded-md bg-[#F3EDE4] px-2 py-0.5 font-mono text-xs font-semibold text-[#231A16]">
                v{ticket.version}
              </span>
            </div>

            <form
              id="ticket-edit-form"
              onSubmit={handleSave}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="detail-status"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Status
                </label>
                <select
                  id="detail-status"
                  disabled={!canEdit}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TicketStatus)}
                  className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                >
                  {ALL_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="detail-type"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                  >
                    Type
                  </label>
                  <select
                    id="detail-type"
                    disabled={!canEdit}
                    value={type}
                    onChange={(e) => setType(e.target.value as TicketType)}
                    className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                  >
                    <option value="Task">Task</option>
                    <option value="Bug">Bug</option>
                    <option value="Story">Story</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="detail-priority"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                  >
                    Priority
                  </label>
                  <select
                    id="detail-priority"
                    disabled={!canEdit}
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TicketPriority)
                    }
                    className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="detail-assignee"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Assignee
                </label>
                <select
                  id="detail-assignee"
                  disabled={!canEdit}
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.user_id} value={member.user_id}>
                      {member.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-labels"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Labels
                </label>
                <input
                  id="detail-labels"
                  type="text"
                  disabled={!canEdit}
                  value={labelsInput}
                  onChange={(e) => setLabelsInput(e.target.value)}
                  placeholder="backend, payments"
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                />
                {parsedLabels.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parsedLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded-md bg-[#F3EDE4] px-2 py-0.5 text-[11px] font-medium text-[#231A16]"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="detail-due-date"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Due Date
                </label>
                <input
                  id="detail-due-date"
                  type="date"
                  disabled={!canEdit}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="block w-full rounded-xl border border-[#E7E0D6] px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F] disabled:bg-[#FAF7F2]"
                />
              </div>

              <dl className="space-y-2 border-t border-[#F3EDE4] pt-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6E6259]">Reporter</dt>
                  <dd className="font-medium text-[#231A16]">
                    {ticket.reporter?.full_name ??
                      `User #${ticket.reporter_id}`}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6E6259]">Updated</dt>
                  <dd className="tabular-nums text-[#6E6259]">
                    {new Date(ticket.updated_at).toLocaleString()}
                  </dd>
                </div>
              </dl>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#F3EDE4] pt-4">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 hover:bg-[#A84830] disabled:opacity-60"
                  >
                    {saving && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteTicket()}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              )}
            </form>
          </section>

          {/* Chronological Activity History */}
          <section className="rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xs">
            <div className="mb-4 flex items-center justify-between border-b border-[#F3EDE4] pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#6E6259]" />
                <h2 className="text-sm font-semibold text-[#231A16]">
                  Activity History
                </h2>
              </div>
              <span className="rounded-md bg-[#F3EDE4] px-2 py-0.5 text-xs font-semibold text-[#6E6259]">
                {activity.length}
              </span>
            </div>

            {activity.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3 text-xs text-[#6E6259]">
                No activity recorded yet.
              </p>
            ) : (
              <ul className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {activity.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-[#231A16]">
                        {entry.actor.full_name}
                      </span>
                      <span className="rounded bg-[#E7E0D6] px-1.5 py-0.5 font-mono text-[10px] text-[#231A16]">
                        {entry.field_name}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-[#6E6259]">
                      {entry.old_value ? (
                        <>
                          <span className="line-through">
                            {entry.old_value}
                          </span>{' '}
                          &rarr;{' '}
                        </>
                      ) : null}
                      <span className="font-medium text-[#231A16]">
                        {entry.new_value ?? '(cleared)'}
                      </span>
                    </p>
                    <p className="mt-1 tabular-nums text-[10px] text-[#9C8E83]">
                      {new Date(entry.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
