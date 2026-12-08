import type {
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../types/tickets'

const TYPE_STYLES: Record<TicketType, string> = {
  Task: 'border-stone-300 bg-stone-100 text-stone-700',
  Bug: 'border-rose-200 bg-rose-50 text-rose-700',
  Story: 'border-teal-200 bg-teal-50 text-teal-800',
}

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  Low: 'border-[#E7E0D6] bg-[#F3EDE4] text-[#6E6259]',
  Medium: 'border-amber-200 bg-amber-50 text-amber-800',
  High: 'border-rose-200 bg-rose-50 text-rose-700',
}

const STATUS_STYLES: Record<TicketStatus, string> = {
  'To Do': 'border-[#E7E0D6] bg-[#F3EDE4] text-[#4A3E37]',
  'In Progress': 'border-[#B8D0DF] bg-[#EFF6FA] text-[#2A5570]',
  'In Review': 'border-amber-200 bg-amber-50 text-amber-800',
  Done: 'border-emerald-200 bg-emerald-50 text-emerald-800',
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
