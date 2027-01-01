import { GENERATED_MISSIONS } from './generatedMissions'

// Saved completion ids start at 1. The deployment and UI both use zero-based indices.
// Count only the unbroken sequence so legacy out-of-order clears cannot skip a gate.
type Clears = ReadonlySet<number> | readonly number[]
export function firstUnfinishedMission(clears: Clears): number {
  const ids: ReadonlySet<number> = Array.isArray(clears) ? new Set(clears) : clears as ReadonlySet<number>
  const next = GENERATED_MISSIONS.findIndex(m => !ids.has(m.id))
  return next < 0 ? GENERATED_MISSIONS.length - 1 : next
}
export function isMissionUnlocked(index: number, clears: Clears): boolean {
  return Number.isInteger(index) && index >= 0 && index <= firstUnfinishedMission(clears)
}
