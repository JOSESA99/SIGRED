import { describe, expect, it } from 'vitest'
import { matchesDeviceStatusFilter } from '../src/inventoryFilters.ts'

describe('matchesDeviceStatusFilter', () => {
  it('shows all non-retired lifecycle states in the default active list', () => {
    expect(matchesDeviceStatusFilter('active', 'not_retired')).toBe(true)
    expect(matchesDeviceStatusFilter('maintenance', 'not_retired')).toBe(true)
    expect(matchesDeviceStatusFilter('planned', 'not_retired')).toBe(true)
    expect(matchesDeviceStatusFilter('retired', 'not_retired')).toBe(false)
  })

  it('supports an explicit retired filter and an all-statuses filter', () => {
    expect(matchesDeviceStatusFilter('retired', 'retired')).toBe(true)
    expect(matchesDeviceStatusFilter('active', 'retired')).toBe(false)
    expect(matchesDeviceStatusFilter('retired', '')).toBe(true)
  })
})
