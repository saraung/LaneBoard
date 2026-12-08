import { useCallback, useEffect, useState } from 'react'

export type ProjectViewTab = 'board' | 'list' | 'members'

export type AppRoute =
  | { name: 'projects' }
  | { name: 'overview' }
  | { name: 'profile' }
  | { name: 'project-detail'; projectKey: string; view: ProjectViewTab }
  | {
      name: 'ticket-detail'
      projectKey: string
      ticketKey: string
      returnView: ProjectViewTab
    }

function parseProjectView(raw: string | null): ProjectViewTab {
  if (raw === 'list' || raw === 'members') return raw
  return 'board'
}

export function parseRoute(
  pathname: string = window.location.pathname,
  search: string = window.location.search,
): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(search)

  if (cleanPath === '/overview') return { name: 'overview' }
  if (cleanPath === '/profile') return { name: 'profile' }

  const ticketMatch = cleanPath.match(
    /^\/projects\/([^/]+)\/tickets\/([^/]+)$/i,
  )
  if (ticketMatch) {
    return {
      name: 'ticket-detail',
      projectKey: decodeURIComponent(ticketMatch[1]).toUpperCase(),
      ticketKey: decodeURIComponent(ticketMatch[2]).toUpperCase(),
      returnView: parseProjectView(params.get('view')),
    }
  }

  const projectMatch = cleanPath.match(/^\/projects\/([^/]+)$/i)
  if (projectMatch) {
    return {
      name: 'project-detail',
      projectKey: decodeURIComponent(projectMatch[1]).toUpperCase(),
      view: parseProjectView(params.get('view')),
    }
  }

  return { name: 'projects' }
}

export function buildPath(route: AppRoute): string {
  switch (route.name) {
    case 'overview':
      return '/overview'
    case 'profile':
      return '/profile'
    case 'project-detail': {
      const base = `/projects/${encodeURIComponent(route.projectKey.toUpperCase())}`
      return route.view === 'board' ? base : `${base}?view=${route.view}`
    }
    case 'ticket-detail': {
      const base = `/projects/${encodeURIComponent(route.projectKey.toUpperCase())}/tickets/${encodeURIComponent(route.ticketKey.toUpperCase())}`
      return route.returnView === 'board'
        ? base
        : `${base}?view=${route.returnView}`
    }
    case 'projects':
    default:
      return '/projects'
  }
}

export function useAppRouter() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute())

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRoute())
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const navigate = useCallback(
    (nextRoute: AppRoute, options: { replace?: boolean } = {}) => {
      const targetPath = buildPath(nextRoute)
      const currentPath = `${window.location.pathname}${window.location.search}`
      if (targetPath !== currentPath) {
        if (options.replace) {
          window.history.replaceState(null, '', targetPath)
        } else {
          window.history.pushState(null, '', targetPath)
        }
      }
      setRoute(nextRoute)
    },
    [],
  )

  return { route, navigate }
}
