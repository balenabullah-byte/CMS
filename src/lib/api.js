let portalRole
let portalAccount
export function setPortalRole(role, accountId) {
  portalRole = role
  portalAccount = accountId
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export async function api(path, { method = 'GET', body, signal, download = false } = {}) {
  let response
  try {
    response = await fetch('/api' + path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(portalRole && !['/me','/auth/login','/auth/logout'].includes(path) && {
          'X-Campus-Role': portalRole, 'X-Campus-Account': String(portalAccount),
        }),
      },
      body: body && JSON.stringify(body),
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError(0, 'Connection lost. Check your connection and try again.')
  }
  if(download && response.ok) return response.blob()
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !Object.hasOwn(data, 'data')) {
    if (response.status === 401 && !['/auth/login', '/me'].includes(path))
      window.dispatchEvent(new Event('session-expired'))
    throw new ApiError(response.status, data.error || 'The campus API is unavailable. Please try again.')
  }
  return data.data
}
export async function all(path, signal) {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = await api(
      path + (path.includes('?') ? '&' : '?') + new URLSearchParams({ limit: 100, offset }),
      { signal },
    )
    rows.push(...page)
    if (page.length < 100) return rows
  }
}
