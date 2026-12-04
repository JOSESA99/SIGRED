import { describe, expect, it } from 'vitest'
import { apiErrorMessage } from '../src/apiErrors.ts'

describe('apiErrorMessage', () => {
  it('explains that a missing API route needs a backend update', () => {
    const message = apiErrorMessage(undefined, 404, '/api/accounts/users/')

    expect(message).toContain('/api/accounts/users/')
    expect(message).toContain('Actualiza y reinicia el backend')
  })

  it('preserves the permission detail returned by the API', () => {
    expect(
      apiErrorMessage({ detail: 'No tienes permiso.' }, 403, '/api/accounts/users/'),
    ).toBe('No tienes permiso.')
  })

  it('formats serializer validation errors by field', () => {
    expect(
      apiErrorMessage({ username: ['Este nombre ya existe.'] }, 400, '/api/accounts/users/'),
    ).toBe('username: Este nombre ya existe.')
  })

  it('points to backend logs for an unreported server error', () => {
    const message = apiErrorMessage(undefined, 500, '/api/accounts/roles/')

    expect(message).toContain('HTTP 500')
    expect(message).toContain('/api/accounts/roles/')
    expect(message).toContain('logs del backend')
  })
})
