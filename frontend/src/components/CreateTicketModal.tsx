import { AlertCircle, Loader2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, ticketsApi } from '../api/client'
import type { ProjectMember } from '../types/projects'
import type { Ticket, TicketPriority, TicketType } from '../types/tickets'

interface CreateTicketModalProps {
  projectId: number
  projectKey: string
  members: ProjectMember[]
  onClose: () => void
  onCreated: (ticket: Ticket) => void
}

export function CreateTicketModal({
  projectId,
  projectKey,
  members,
  onClose,
  onCreated,
}: CreateTicketModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<TicketType>('Task')
  const [priority, setPriority] = useState<TicketPriority>('Medium')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [labelsInput, setLabelsInput] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Ticket title is required.')
      return
    }

    const labels = labelsInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    setSubmitting(true)
    try {
      const created = await ticketsApi.create(projectId, {
        title: cleanTitle,
        description: description.trim(),
        type,
        priority,
        assignee_id: assigneeId ? Number(assigneeId) : null,
        labels,
        due_date: dueDate || null,
      })
      onCreated(created)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not create ticket.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-ticket-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1714]/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#E7E0D6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E7E0D6] px-6 py-4">
          <div>
            <h2
              id="create-ticket-title"
              className="text-lg font-semibold text-[#231A16]"
            >
              Create Ticket
            </h2>
            <p className="text-xs text-[#6E6259]">
              New ticket in {projectKey} (starts in To Do).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="ticket-title"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
            >
              Title
            </label>
            <input
              id="ticket-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summarize the task, bug, or story"
              className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ticket-type"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Type
              </label>
              <select
                id="ticket-type"
                value={type}
                onChange={(e) => setType(e.target.value as TicketType)}
                className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
              >
                <option value="Task">Task</option>
                <option value="Bug">Bug</option>
                <option value="Story">Story</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ticket-priority"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Priority
              </label>
              <select
                id="ticket-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ticket-assignee"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Assignee
              </label>
              <select
                id="ticket-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="block w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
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
                htmlFor="ticket-due-date"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Due Date
              </label>
              <input
                id="ticket-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ticket-labels"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
            >
              Labels (comma-separated)
            </label>
            <input
              id="ticket-labels"
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="backend, payments, urgent"
              className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
            />
          </div>

          <div>
            <label
              htmlFor="ticket-description"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
            >
              Description
            </label>
            <textarea
              id="ticket-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, reproduction steps, or notes..."
              className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E7E0D6] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-semibold text-[#231A16] hover:bg-[#F3EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 hover:bg-[#A84830] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? 'Creating...' : 'Create Ticket'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
