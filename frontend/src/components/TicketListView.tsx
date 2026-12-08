import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { ApiError, ticketsApi } from '../api/client'
import type { ProjectMember } from '../types/projects'
import type {
  PaginatedTicketsResponse,
  SortDirection,
  Ticket,
  TicketPriority,
  TicketSortField,
  TicketStatus,
  TicketType,
} from '../types/tickets'
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from './TicketBadges'

interface TicketListViewProps {
  projectId: number
  members: ProjectMember[]
  refreshNonce: number
  onSelectTicket: (ticket: Ticket) => void
}

function TicketListRowsSkeleton() {
  return (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
        <tr key={row} className="animate-pulse">
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-5 w-14 rounded bg-[#E7E0D6]" />
          </td>
          <td className="px-4 py-3.5">
            <div className="h-4 w-56 max-w-full rounded bg-[#EFE8DF]" />
            <div className="mt-1.5 h-3.5 w-16 rounded bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-5 w-14 rounded-md bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-5 w-16 rounded-md bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-5 w-20 rounded-full bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-3.5 w-24 rounded bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-3.5 w-20 rounded bg-[#F3EDE4]" />
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            <div className="h-3.5 w-20 rounded bg-[#F3EDE4]" />
          </td>
        </tr>
      ))}
    </>
  )
}

export function TicketListView({
  projectId,
  members,
  refreshNonce,
  onSelectTicket,
}: TicketListViewProps) {
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('')
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>('')
  const [typeFilter, setTypeFilter] = useState<TicketType | ''>('')
  const [assigneeFilter, setAssigneeFilter] = useState<number | ''>('')
  const [labelFilter, setLabelFilter] = useState('')
  const [dueFrom, setDueFrom] = useState('')
  const [dueTo, setDueTo] = useState('')

  const [sortBy, setSortBy] = useState<TicketSortField>('ticket_number')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [data, setData] = useState<PaginatedTicketsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchInput)
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    ticketsApi
      .list(projectId, {
        status: statusFilter,
        priority: priorityFilter,
        type: typeFilter,
        assignee_id: assigneeFilter,
        label: labelFilter,
        due_date_from: dueFrom,
        due_date_to: dueTo,
        q: debouncedQ,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: pageSize,
      })
      .then((res) => {
        if (!active) return
        setData(res)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof ApiError ? err.detail : 'Could not load tickets.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [
    projectId,
    statusFilter,
    priorityFilter,
    typeFilter,
    assigneeFilter,
    labelFilter,
    dueFrom,
    dueTo,
    debouncedQ,
    sortBy,
    sortDir,
    page,
    pageSize,
    refreshNonce,
  ])

  function handleSort(field: TicketSortField) {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortDir('asc')
    }
    setPage(1)
  }

  function clearAllFilters() {
    setSearchInput('')
    setDebouncedQ('')
    setStatusFilter('')
    setPriorityFilter('')
    setTypeFilter('')
    setAssigneeFilter('')
    setLabelFilter('')
    setDueFrom('')
    setDueTo('')
    setPage(1)
  }

  function renderSortIcon(field: TicketSortField) {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3 w-3 text-[#9C8E83]" />
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#C2593F]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#C2593F]" />
    )
  }

  const hasFilters = Boolean(
    searchInput ||
      statusFilter ||
      priorityFilter ||
      typeFilter ||
      assigneeFilter !== '' ||
      labelFilter ||
      dueFrom ||
      dueTo,
  )

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const totalPages = data?.total_pages ?? 1
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1
  const endItem = Math.min(page * pageSize, total)

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6259]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title or description..."
              aria-label="Search tickets"
              className="block w-full rounded-xl border border-[#E7E0D6] py-2 pl-9 pr-3 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
            />
          </div>

          <select
            value={statusFilter}
            aria-label="Filter by status"
            onChange={(e) => {
              setStatusFilter(e.target.value as TicketStatus | '')
              setPage(1)
            }}
            className="rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
          >
            <option value="">All statuses</option>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="In Review">In Review</option>
            <option value="Done">Done</option>
          </select>

          <select
            value={priorityFilter}
            aria-label="Filter by priority"
            onChange={(e) => {
              setPriorityFilter(e.target.value as TicketPriority | '')
              setPage(1)
            }}
            className="rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
          >
            <option value="">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={typeFilter}
            aria-label="Filter by type"
            onChange={(e) => {
              setTypeFilter(e.target.value as TicketType | '')
              setPage(1)
            }}
            className="rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
          >
            <option value="">All types</option>
            <option value="Task">Task</option>
            <option value="Bug">Bug</option>
            <option value="Story">Story</option>
          </select>

          <select
            value={assigneeFilter}
            aria-label="Filter by assignee"
            onChange={(e) => {
              setAssigneeFilter(
                e.target.value ? Number(e.target.value) : '',
              )
              setPage(1)
            }}
            className="rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-sm text-[#231A16] outline-none focus:border-[#C2593F]"
          >
            <option value="">All assignees</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.full_name}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={labelFilter}
            onChange={(e) => {
              setLabelFilter(e.target.value)
              setPage(1)
            }}
            placeholder="Filter by label..."
            aria-label="Filter by label"
            className="rounded-xl border border-[#E7E0D6] px-3 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none focus:border-[#C2593F]"
          />

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dueFrom}
              aria-label="Due date from"
              title="Due date from"
              onChange={(e) => {
                setDueFrom(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-xl border border-[#E7E0D6] px-2.5 py-2 text-xs text-[#231A16] outline-none focus:border-[#C2593F]"
            />
            <span className="text-xs text-[#9C8E83]">&ndash;</span>
            <input
              type="date"
              value={dueTo}
              aria-label="Due date to"
              title="Due date to"
              onChange={(e) => {
                setDueTo(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-xl border border-[#E7E0D6] px-2.5 py-2 text-xs text-[#231A16] outline-none focus:border-[#C2593F]"
            />
          </div>
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#6E6259] hover:bg-[#F3EDE4] hover:text-[#231A16]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear filters</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-2xs">
        {loading && items.length > 0 && (
          <div className="h-0.5 w-full animate-pulse bg-[#C2593F]/70" />
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E7E0D6] text-left text-sm">
            <thead className="bg-[#F3EDE4]/70 text-xs font-semibold uppercase tracking-wide text-[#6E6259]">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('ticket_number')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Key</span>
                    {renderSortIcon('ticket_number')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('title')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Title</span>
                    {renderSortIcon('title')}
                  </button>
                </th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('priority')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Priority</span>
                    {renderSortIcon('priority')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Status</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('due_date')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Due</span>
                    {renderSortIcon('due_date')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('updated_at')}
                    className="inline-flex items-center gap-1 hover:text-[#231A16]"
                  >
                    <span>Updated</span>
                    {renderSortIcon('updated_at')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#F3EDE4] transition-opacity duration-150 ${
                loading && items.length > 0 ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              {loading && items.length === 0 ? (
                <TicketListRowsSkeleton />
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-[#6E6259]"
                  >
                    No tickets match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => onSelectTicket(ticket)}
                    className="cursor-pointer transition hover:bg-[#FAF7F2]"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded bg-[#231A16] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {ticket.key}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="truncate font-medium text-[#231A16]">
                        {ticket.title}
                      </p>
                      {ticket.labels.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {ticket.labels.slice(0, 3).map((lbl) => (
                            <span
                              key={lbl}
                              className="rounded bg-[#F3EDE4] px-1.5 py-0.5 text-[10px] text-[#6E6259]"
                            >
                              {lbl}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <TicketTypeBadge type={ticket.type} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <TicketPriorityBadge priority={ticket.priority} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <TicketStatusBadge status={ticket.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#6E6259]">
                      {ticket.assignee?.full_name ?? 'Unassigned'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-[#6E6259]">
                      {ticket.due_date ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-[#6E6259]">
                      {new Date(ticket.updated_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E0D6] px-4 py-3 text-xs text-[#6E6259]">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong className="text-[#231A16]">{startItem}</strong>
              &ndash;<strong className="text-[#231A16]">{endItem}</strong> of{' '}
              <strong className="text-[#231A16]">{total}</strong>
            </span>
            <select
              value={pageSize}
              aria-label="Rows per page"
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="rounded-lg border border-[#E7E0D6] bg-white px-2 py-1 text-xs text-[#231A16]"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1 font-medium text-[#231A16] hover:bg-[#F3EDE4] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <span className="px-1 font-medium text-[#231A16]">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1 font-medium text-[#231A16] hover:bg-[#F3EDE4] disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
