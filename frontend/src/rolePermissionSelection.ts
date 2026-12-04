export function togglePermissionSelection(currentIds: number[], targetIds: number[]): number[] {
  const targets = new Set(targetIds)
  const current = new Set(currentIds)

  if (targetIds.every((id) => current.has(id))) {
    return currentIds.filter((id) => !targets.has(id))
  }

  return [...new Set([...currentIds, ...targetIds])]
}
