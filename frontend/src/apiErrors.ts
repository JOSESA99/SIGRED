function errorText(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)]
  if (Array.isArray(value)) return value.flatMap(errorText)
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(errorText)
  return []
}

export function apiErrorMessage(payload: unknown, status: number, path: string): string {
  if (payload !== null && typeof payload === 'object' && !Array.isArray(payload)) {
    const body = payload as Record<string, unknown>
    const detail = errorText(body.detail).join(' ')
    if (detail) return detail

    const fields = Object.entries(body)
      .filter(([field]) => field !== 'detail')
      .map(([field, messages]) => {
        const message = errorText(messages).join(' ')
        return message ? `${field}: ${message}` : ''
      })
      .filter(Boolean)
    if (fields.length) return fields.join(' ')
  } else {
    const message = errorText(payload).join(' ')
    if (message) return message
  }

  if (status === 404) {
    return `El backend no encontró la ruta ${path} (HTTP 404). Actualiza y reinicia el backend de SIGRED para incluir esta API.`
  }
  if (status >= 500) {
    return `El backend de SIGRED respondió con HTTP ${status} al consultar ${path}. Revisa los logs del backend.`
  }
  if (status === 401) return `La sesión expiró al consultar ${path}. Inicia sesión nuevamente.`
  if (status === 403) return `No tienes permiso para consultar ${path} (HTTP 403).`
  return `La solicitud a ${path} falló con HTTP ${status}.`
}
