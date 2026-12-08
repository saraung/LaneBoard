import type { ProjectRole } from '../types/projects'

interface RoleBadgeProps {
  role: ProjectRole
}

const ROLE_STYLES: Record<ProjectRole, string> = {
  admin: 'border-[#E9B8AB] bg-[#FDF1ED] text-[#9E3F28]',
  member: 'border-amber-200 bg-amber-50 text-amber-800',
  viewer: 'border-[#E7E0D6] bg-[#F3EDE4] text-[#6E6259]',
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
