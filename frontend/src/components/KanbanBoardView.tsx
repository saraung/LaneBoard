import {
  AlertCircle,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  GripVertical,
  RefreshCw,
  RotateCcw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ApiError, ticketsApi } from '../api/client'
import type {
  Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../types/tickets'
import { TicketPriorityBadge, TicketTypeBadge } from './TicketBadges'

interface KanbanBoardViewProps {
  projectId: number
  currentUserId: number
  tickets: Ticket[]
  loading?: boolean
  canEdit: boolean
  onTicketUpdated: (ticket: Ticket) => void
  onRefreshRequested: () => void
  onSelectTicket: (ticket: Ticket) => void
}

export function KanbanBoardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading Kanban board" className="space-y-4">
      {/* Compact Quick-Filter Bar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E7E0D6] bg-white px-4 py-3 shadow-2xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="h-8 w-56 animate-pulse rounded-xl bg-[#F3EDE4]" />
          <div className="h-8 w-28 animate-pulse rounded-xl bg-[#F3EDE4]" />
          <div className="h-8 w-24 animate-pulse rounded-xl bg-[#F3EDE4]" />
          <div className="h-8 w-24 animate-pulse rounded-xl bg-[#F3EDE4]" />
        </div>
        <div className="h-4 w-20 animate-pulse rounded bg-[#EFE8DF]" />
      </div>

      {/* 4 Columns Skeleton */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => (
          <div
            key={col.status}
            className={`flex min-h-[420px] flex-col rounded-2xl border border-[#E7E0D6] border-t-4 ${col.accent} bg-[#F3EDE4]/70`}
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D6]/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                <div className="h-3.5 w-20 animate-pulse rounded bg-[#E7E0D6]" />
              </div>
              <div className="h-5 w-7 animate-pulse rounded-full bg-white" />
            </div>

            <div className="flex-1 space-y-3 p-3.5">
              {[0, 1, 2].map((card) => (
                <div
                  key={card}
                  className="animate-pulse rounded-xl border border-[#E7E0D6] bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-14 rounded bg-[#E7E0D6]" />
                    <div className="flex gap-1">
                      <div className="h-4 w-10 rounded bg-[#F3EDE4]" />
                      <div className="h-4 w-12 rounded bg-[#F3EDE4]" />
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <div className="h-3.5 w-full rounded bg-[#EFE8DF]" />
                    <div className="h-3.5 w-3/4 rounded bg-[#F3EDE4]" />
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#F3EDE4] pt-2.5">
                    <div className="h-3 w-20 rounded bg-[#F3EDE4]" />
                    <div className="h-6 w-6 rounded-full bg-[#FDF1ED]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const COLUMN_PREVIEW_LIMIT = 8

const COLUMNS: { status: TicketStatus; accent: string; dot: string }[] = [
  { status: 'To Do', accent: 'border-t-[#9C8E83]', dot: 'bg-[#9C8E83]' },
  { status: 'In Progress', accent: 'border-t-[#3B6E8C]', dot: 'bg-[#3B6E8C]' },
  { status: 'In Review', accent: 'border-t-amber-500', dot: 'bg-amber-500' },
  { status: 'Done', accent: 'border-t-emerald-600', dot: 'bg-emerald-600' },
]

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function KanbanBoardView({
  projectId,
  currentUserId,
  tickets,
  loading = false,
  canEdit,
  onTicketUpdated,
  onRefreshRequested,
  onSelectTicket,
}: KanbanBoardViewProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>('')
  const [typeFilter, setTypeFilter] = useState<TicketType | ''>('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [expandedColumns, setExpandedColumns] = useState<
    Partial<Record<TicketStatus, boolean>>
  >({})

  const [draggingId, setDraggingId] = useState<number | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TicketStatus | null>(
    null,
  )
  const [movingTicketId, setMovingTicketId] = useState<number | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)
  const [isConflict, setIsConflict] = useState(false)

  const hasActiveFilters = Boolean(
    searchQuery.trim() || priorityFilter || typeFilter || onlyMine,
  )

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tickets.filter((ticket) => {
      if (
        q &&
        !ticket.key.toLowerCase().includes(q) &&
        !ticket.title.toLowerCase().includes(q)
      ) {
        return false
      }
      if (priorityFilter && ticket.priority !== priorityFilter) {
        return false
      }
      if (typeFilter && ticket.type !== typeFilter) {
        return false
      }
      if (onlyMine && ticket.assignee_id !== currentUserId) {
        return false
      }
      return true
    })
  }, [tickets, searchQuery, priorityFilter, typeFilter, onlyMine, currentUserId])

  function resetFilters() {
    setSearchQuery('')
    setPriorityFilter('')
    setTypeFilter('')
    setOnlyMine(false)
  }

  function toggleColumnExpanded(status: TicketStatus) {
    setExpandedColumns((prev) => ({
      ...prev,
      [status]: !prev[status],
    }))
  }

  async function handleDrop(targetStatus: TicketStatus) {
    setDragOverColumn(null)
    if (!canEdit || draggingId === null) {
      setDraggingId(null)
      return
    }

    const dragged = tickets.find((t) => t.id === draggingId)
    setDraggingId(null)
    if (!dragged || dragged.status === targetStatus) {
      return
    }

    setMoveError(null)
    setIsConflict(false)
    setMovingTicketId(dragged.id)

    try {
      const updated = await ticketsApi.update(projectId, dragged.id, {
        version: dragged.version,
        status: targetStatus,
      })
      onTicketUpdated(updated)
    } catch (err) {
      if (err instanceof ApiError) {
        setMoveError(err.detail)
        setIsConflict(err.status === 409)
      } else {
        setMoveError('Could not move ticket.')
      }
    } finally {
      setMovingTicketId(null)
    }
  }

  if (loading && tickets.length === 0) {
    return <KanbanBoardSkeleton />
  }

  return (
    <div className="space-y-4">
      {/* Compact Quick-Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E7E0D6] bg-white px-4 py-3 shadow-2xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6259]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by key or title..."
              aria-label="Filter board by key or title"
              className="block w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] py-1.5 pl-8 pr-3 text-xs text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:bg-white focus:ring-2 focus:ring-[#C2593F]/15"
            />
          </div>

          <select
            value={priorityFilter}
            aria-label="Filter board by priority"
            onChange={(e) =>
              setPriorityFilter(e.target.value as TicketPriority | '')
            }
            className="rounded-xl border border-[#E7E0D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none transition focus:border-[#C2593F]"
          >
            <option value="">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={typeFilter}
            aria-label="Filter board by type"
            onChange={(e) => setTypeFilter(e.target.value as TicketType | '')}
            className="rounded-xl border border-[#E7E0D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#231A16] outline-none transition focus:border-[#C2593F]"
          >
            <option value="">All types</option>
            <option value="Task">Task</option>
            <option value="Bug">Bug</option>
            <option value="Story">Story</option>
          </select>

          <button
            type="button"
            aria-pressed={onlyMine}
            onClick={() => setOnlyMine((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              onlyMine
                ? 'border-[#C2593F] bg-[#FDF1ED] text-[#9E3F28]'
                : 'border-[#E7E0D6] bg-white text-[#6E6259] hover:bg-[#F3EDE4] hover:text-[#231A16]'
            }`}
          >
            <UserIcon className="h-3.5 w-3.5" />
            <span>My tickets</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-xs text-[#6E6259]">
          <span>
            {hasActiveFilters
              ? `${filteredTickets.length} of ${tickets.length} tickets`
              : `${tickets.length} tickets`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {moveError && (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            isConflict
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{moveError}</span>
          </div>
          <div className="flex items-center gap-2">
            {isConflict && (
              <button
                type="button"
                onClick={() => {
                  setMoveError(null)
                  setIsConflict(false)
                  onRefreshRequested()
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refresh Board</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMoveError(null)
                setIsConflict(false)
              }}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const colTickets = filteredTickets.filter(
            (t) => t.status === col.status,
          )
          const isDropTarget = dragOverColumn === col.status
          const hasOverflow = colTickets.length > COLUMN_PREVIEW_LIMIT
          const isExpanded = Boolean(expandedColumns[col.status])
          const visibleTickets =
            hasOverflow && !isExpanded
              ? colTickets.slice(0, COLUMN_PREVIEW_LIMIT)
              : colTickets
          const hiddenCount = colTickets.length - visibleTickets.length

          return (
            <div
              key={col.status}
              onDragOver={(e) => {
                if (!canEdit) return
                e.preventDefault()
                if (dragOverColumn !== col.status) {
                  setDragOverColumn(col.status)
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverColumn(null)
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                void handleDrop(col.status)
              }}
              className={`flex min-h-[360px] flex-col rounded-2xl border border-t-4 bg-[#F3EDE4]/75 transition ${
                col.accent
              } ${
                isDropTarget
                  ? 'border-[#C2593F] bg-[#FDF1ED]/70 ring-2 ring-[#C2593F]/25'
                  : 'border-[#E7E0D6]'
              }`}
            >
              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#231A16]">
                    {col.status}
                  </h3>
                </div>
                <span className="rounded-md border border-[#E7E0D6] bg-white px-2 py-0.5 text-xs font-semibold text-[#6E6259]">
                  {colTickets.length}
                </span>
              </div>

              <div className="flex-1 space-y-3 px-3.5 pb-3.5">
                {colTickets.length === 0 ? (
                  <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[#D8CFC2] bg-white/60 text-xs text-[#6E6259]">
                    {isDropTarget ? 'Drop ticket here' : 'No tickets'}
                  </div>
                ) : (
                  <>
                    {visibleTickets.map((ticket) => {
                      const doneSubtasks = ticket.subtasks.filter(
                        (s) => s.is_done,
                      ).length
                      const isMoving = movingTicketId === ticket.id

                      return (
                        <div
                          key={ticket.id}
                          draggable={canEdit && !isMoving}
                          onDragStart={() => setDraggingId(ticket.id)}
                          onDragEnd={() => {
                            setDraggingId(null)
                            setDragOverColumn(null)
                          }}
                          onClick={() => onSelectTicket(ticket)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onSelectTicket(ticket)
                            }
                          }}
                          className={`group cursor-pointer rounded-xl border border-[#E7E0D6] bg-white p-3.5 shadow-2xs transition hover:border-[#C2593F]/60 hover:shadow-sm ${
                            draggingId === ticket.id || isMoving
                              ? 'opacity-50'
                              : ''
                          }`}
                        >
                          {/* Row 1: Key + Type & Priority Badges */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {canEdit && (
                                <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#B8ABA1] group-hover:text-[#6E6259]" />
                              )}
                              <span className="shrink-0 rounded bg-[#231A16] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                                {ticket.key}
                              </span>
                              <TicketTypeBadge type={ticket.type} />
                            </div>
                            <TicketPriorityBadge priority={ticket.priority} />
                          </div>

                          {/* Row 2: 2-line Clamped Title */}
                          <p className="mt-2.5 line-clamp-2 text-sm font-semibold leading-snug text-[#231A16] group-hover:text-[#C2593F]">
                            {ticket.title}
                          </p>

                          {/* Row 3: Clean Footer */}
                          <div className="mt-3 flex items-center justify-between border-t border-[#F3EDE4] pt-2.5 text-[11px] text-[#6E6259]">
                            <div className="flex items-center gap-2.5">
                              {ticket.subtasks.length > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <CheckSquare className="h-3 w-3 text-[#9C8E83]" />
                                  <span>
                                    {doneSubtasks}/{ticket.subtasks.length}
                                  </span>
                                </span>
                              )}
                              {ticket.due_date && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-[#9C8E83]" />
                                  <span>{ticket.due_date}</span>
                                </span>
                              )}
                            </div>

                            {ticket.assignee ? (
                              <span
                                title={ticket.assignee.full_name}
                                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FDF1ED] text-[10px] font-semibold text-[#9E3F28] ring-1 ring-[#E9B8AB]"
                              >
                                {getInitials(ticket.assignee.full_name)}
                              </span>
                            ) : (
                              <span className="text-[10px] text-[#9C8E83]">
                                Unassigned
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}

                    {hasOverflow && (
                      <button
                        type="button"
                        onClick={() => toggleColumnExpanded(col.status)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#6E6259] transition hover:border-[#C2593F]/60 hover:text-[#C2593F]"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Show less</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>Show all ({hiddenCount} more)</span>
                          </>
                        )}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
