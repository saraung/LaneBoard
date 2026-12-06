import type { ProjectRole } from '../types/projects'

interface RoleBadgeProps {
  role: ProjectRole
}

const ROLE_STYLES: Record<ProjectRole, string> = {
  admin: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  member: 'border-sky-200 bg-sky-50 text-sky-700',
  viewer: 'border-slate-200 bg-slate-100 text-slate-600',
}

const ROLE_LABELS: Record<ProjectRole, string> = {
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
}

export function RoleBadge({ role }: RoleBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_STYLES[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  )
}
