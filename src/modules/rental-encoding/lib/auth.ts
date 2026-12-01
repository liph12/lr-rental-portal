const TOKEN_KEY = 'rental_encoding_auth_token'
export const AUTH_API_URL = 'https://leuteriorealty.com/api/authenticate'

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

const ROUTE_KEY = 'rental_encoding_default_route'
/** Home dashboard URL. Entered/seeded manually for now; it will be generated automatically later. */
export const DEFAULT_DASHBOARD_URL = 'https://leuteriorealty.com/admin/dashboard'

/** The user's dedicated home dashboard URL, stored in localStorage as `defaultUserRoute`. */
export function getDefaultUserRoute(): string {
  let route = localStorage.getItem(ROUTE_KEY)
  if (!route) {
    route = DEFAULT_DASHBOARD_URL
    localStorage.setItem(ROUTE_KEY, route)
  }
  return route
}

export function setDefaultUserRoute(route: string): void {
  localStorage.setItem(ROUTE_KEY, route.trim())
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token.trim())
  getDefaultUserRoute() // make sure defaultUserRoute exists next to the token
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(ROUTE_KEY)
}

/** Returns true if the stored token is accepted by the API. */
export async function validateToken(token: string): Promise<boolean> {
  const res = await fetch(AUTH_API_URL, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  return res.ok
}

/**
 * Pages are opened as /path?auth=BEARER_TOKEN. The token is stored in localStorage and removed from
 * the address bar straight away (so it stays out of history and screenshots). Without `auth` the
 * stored token is used.
 */
export function takeTokenFromUrl(): string | null {
  const url = new URL(window.location.href)
  const auth = url.searchParams.get('auth')?.trim()
  if (auth) {
    setAuthToken(auth)
    url.searchParams.delete('auth')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  return getAuthToken()
}
