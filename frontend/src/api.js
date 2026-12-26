const API_BASE = (import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '')

export async function api(url, options = {}) {
  const fullUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE}${url}`
  const res = await fetch(fullUrl, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}
