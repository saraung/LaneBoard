import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, ticketsApi } from '../api/client'
import type { ProjectMember, ProjectRole } from '../types/projects'
import type {
  Subtask,
  Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../types/tickets'
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from './TicketBadges'

interface TicketDetailModalProps {
  ticket: Ticket
  projectId: number
  myRole: ProjectRole
  members: ProjectMember[]
  onClose: () => void
  onUpdated: (ticket: Ticket) => void
  onDeleted: (ticketId: number) => void
}

const ALL_STATUSES: TicketStatus[] = [
  'To Do',
  'In Progress',
  'In Review',
  'Done',
]

export function TicketDetailModal({
  ticket: initialTicket,
  projectId,
  myRole,
  members,
  onClose,
  onUpdated,
  onDeleted,
}: TicketDetailModalProps) {
  const [ticket, setTicket] = useState<Ticket>(initialTicket)
  const [title, setTitle] = useState(initialTicket.title)
  const [description, setDescription] = useState(initialTicket.description)
  const [type, setType] = useState<TicketType>(initialTicket.type)
  const [priority, setPriority] = useState<TicketPriority>(
    initialTicket.priority,
  )
  const [status, setStatus] = useState<TicketStatus>(initialTicket.status)
  const [assigneeId, setAssigneeId] = useState<string>(
    initialTicket.assignee_id ? String(initialTicket.assignee_id) : '',
  )
  const [labelsInput, setLabelsInput] = useState(
    initialTicket.labels.join(', '),
  )
  const [dueDate, setDueDate] = useState(initialTicket.due_date ?? '')

  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [busySubtaskId, setBusySubtaskId] = useState<number | null>(null)

  const [saving, setSaving] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isConflictError, setIsConflictError] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  const canEdit = myRole === 'admin' || myRole === 'member'
  const isAdmin = myRole === 'admin'

  function syncFromTicket(fresh: Ticket) {
    setTicket(fresh)
    setTitle(fresh.title)
    setDescription(fresh.description)
    setType(fresh.type)
    setPriority(fresh.priority)
    setStatus(fresh.status)
    setAssigneeId(fresh.assignee_id ? String(fresh.assignee_id) : '')
    setLabelsInput(fresh.labels.join(', '))
    setDueDate(fresh.due_date ?? '')
    onUpdated(fresh)
  }

  async function handleReloadLatest() {
    setReloading(true)
    setError(null)
    setIsConflictError(false)
    setSuccess(null)
    try {
      const fresh = await ticketsApi.get(projectId, ticket.id)
      syncFromTicket(fresh)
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
    if (!canEdit) return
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
      const updated = await ticketsApi.update(projectId, ticket.id, {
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
      syncFromTicket(updated)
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
    if (!canEdit) return
    const clean = newSubtaskTitle.trim()
    if (!clean) return

    setError(null)
    setIsConflictError(false)
    setAddingSubtask(true)
    try {
      const created = await ticketsApi.createSubtask(
        projectId,
        ticket.id,
        clean,
      )
      const nextTicket = {
        ...ticket,
        subtasks: [...ticket.subtasks, created],
      }
      setTicket(nextTicket)
      onUpdated(nextTicket)
      setNewSubtaskTitle('')
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not add sub-task.',
      )
    } finally {
      setAddingSubtask(false)
    }
  }

  async function handleToggleSubtask(subtask: Subtask) {
    if (!canEdit) return
    setError(null)
    setIsConflictError(false)
    setBusySubtaskId(subtask.id)
    try {
      const updated = await ticketsApi.updateSubtask(
        projectId,
        ticket.id,
        subtask.id,
        { is_done: !subtask.is_done },
      )
      const nextTicket = {
        ...ticket,
        subtasks: ticket.subtasks.map((s) =>
          s.id === subtask.id ? updated : s,
        ),
      }
      setTicket(nextTicket)
      onUpdated(nextTicket)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not update sub-task.',
      )
    } finally {
      setBusySubtaskId(null)
    }
  }

  async function handleDeleteSubtask(subtaskId: number) {
    if (!canEdit) return
    setError(null)
    setIsConflictError(false)
    setBusySubtaskId(subtaskId)
    try {
      await ticketsApi.deleteSubtask(projectId, ticket.id, subtaskId)
      const nextTicket = {
        ...ticket,
        subtasks: ticket.subtasks.filter((s) => s.id !== subtaskId),
      }
      setTicket(nextTicket)
      onUpdated(nextTicket)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not delete sub-task.',
      )
    } finally {
      setBusySubtaskId(null)
    }
  }

  async function handleDeleteTicket() {
    if (!isAdmin) return
    setError(null)
    setDeleting(true)
    try {
      await ticketsApi.remove(projectId, ticket.id)
      onDeleted(ticket.id)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not delete ticket.',
      )
      setDeleting(false)
    }
  }

  const doneCount = ticket.subtasks.filter((s) => s.is_done).length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
              {ticket.key}
            </span>
            <TicketTypeBadge type={ticket.type} />
            <TicketPriorityBadge priority={ticket.priority} />
            <TicketStatusBadge status={ticket.status} />
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
              v{ticket.version}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleReloadLatest()}
              disabled={reloading}
              title="Refresh latest ticket"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${reloading ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket detail"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {error && (
            <div
              role="alert"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                isConflictError
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-red-200 bg-red-50 text-red-700'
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

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label
                htmlFor="detail-ticket-title"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Title
              </label>
              <input
                id="detail-ticket-title"
                type="text"
                disabled={!canEdit}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="detail-ticket-status"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Status
                </label>
                <select
                  id="detail-ticket-status"
                  disabled={!canEdit}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TicketStatus)}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                >
                  {ALL_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-ticket-type"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Type
                </label>
                <select
                  id="detail-ticket-type"
                  disabled={!canEdit}
                  value={type}
                  onChange={(e) => setType(e.target.value as TicketType)}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                >
                  <option value="Task">Task</option>
                  <option value="Bug">Bug</option>
                  <option value="Story">Story</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-ticket-priority"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Priority
                </label>
                <select
                  id="detail-ticket-priority"
                  disabled={!canEdit}
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as TicketPriority)
                  }
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-ticket-assignee"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Assignee
                </label>
                <select
                  id="detail-ticket-assignee"
                  disabled={!canEdit}
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                >
                  <option value="">Unassigned</option>
                  {members.map((member) => (
                    <option key={member.user_id} value={member.user_id}>
                      {member.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="detail-ticket-labels"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Labels
                </label>
                <input
                  id="detail-ticket-labels"
                  type="text"
                  disabled={!canEdit}
                  value={labelsInput}
                  onChange={(e) => setLabelsInput(e.target.value)}
                  placeholder="backend, payments"
                  className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="detail-ticket-due-date"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Due Date
                </label>
                <input
                  id="detail-ticket-due-date"
                  type="date"
                  disabled={!canEdit}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="detail-ticket-description"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Description
              </label>
              <textarea
                id="detail-ticket-description"
                rows={3}
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:bg-slate-50"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div>
                Reported by{' '}
                <span className="font-medium text-slate-700">
                  {ticket.reporter?.full_name ?? `User #${ticket.reporter_id}`}
                </span>{' '}
                &middot; Updated{' '}
                {new Date(ticket.updated_at).toLocaleString()}
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteTicket()}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deleting ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              )}
            </div>
          </form>

          {/* Sub-tasks Section */}
          <div className="border-t border-slate-100 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Sub-tasks
              </h3>
              <span className="text-xs font-medium text-slate-500">
                {doneCount} / {ticket.subtasks.length} completed
              </span>
            </div>

            {ticket.subtasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                No sub-tasks yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {ticket.subtasks.map((subtask) => {
                  const busy = busySubtaskId === subtask.id
                  return (
                    <li
                      key={subtask.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          checked={subtask.is_done}
                          disabled={!canEdit || busy}
                          onChange={() => void handleToggleSubtask(subtask)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span
                          className={
                            subtask.is_done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800'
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
                          className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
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
              <form onSubmit={handleAddSubtask} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add a sub-task..."
                  aria-label="New sub-task title"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={addingSubtask || !newSubtaskTitle.trim()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
