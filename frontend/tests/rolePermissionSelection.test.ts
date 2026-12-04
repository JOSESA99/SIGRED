import { describe, expect, it } from 'vitest'
import { togglePermissionSelection } from '../src/rolePermissionSelection.ts'

describe('togglePermissionSelection', () => {
  it('selects every permission in a group without duplicating selected values', () => {
    expect(togglePermissionSelection([1], [1, 2, 3])).toEqual([1, 2, 3])
  })

  it('removes only the selected group when all its permissions are already selected', () => {
    expect(togglePermissionSelection([1, 2, 3], [1, 2])).toEqual([3])
  })
})
