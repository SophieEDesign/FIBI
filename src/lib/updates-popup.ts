const QUIET_PATHS = ['/suggest', '/add', '/board']

/** Pages where the updates popup should stay closed unless someone asks for it. */
export function shouldSkipUpdatesPopupAutoOpen(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return QUIET_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
