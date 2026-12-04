export function matchesDeviceStatusFilter(status: string, filter: string): boolean {
  if (!filter) return true
  if (filter === 'not_retired') return status !== 'retired'
  return status === filter
}
