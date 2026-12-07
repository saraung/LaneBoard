import type {
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../types/tickets'

const TYPE_STYLES: Record<TicketType, string> = {
  Task: 'border-sky-200 bg-sky-50 text-sky-700',
  Bug: 'border-rose-200 bg-rose-50 text-rose-700',
  Story: 'border-emerald-200 bg-emerald-50 text-emerald-700',
}

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  Low: 'border-slate-200 bg-slate-100 text-slate-600',
  Medium: 'border-amber-200 bg-amber-50 text-amber-700',
  High: 'border-red-200 bg-red-50 text-red-700',
}

const STATUS_STYLES: Record<TicketStatus, string> = {
  'To Do': 'border-slate-200 bg-slate-100 text-slate-700',
  'In Progress': 'border-indigo-200 bg-indigo-50 text-indigo-700',
  'In Review': 'border-amber-200 bg-amber-50 text-amber-700',
  Done: 'border-emerald-200 bg-emerald-50 text-emerald-700',
}

export function TicketTypeBadge({ type }: { type: TicketType }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${TYPE_STYLES[type]}`}
    >
      {type}
    </span>
  )
}

export function TicketPriorityBadge({
  priority,
}: {
  priority: TicketPriority
}) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  )
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  )
}
