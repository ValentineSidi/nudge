import type { ProposedPlacement, RepGroupActivity, RosterEntry } from '../types'

export function normalizeAdmission(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase()
}

export function generateDemoJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

/**
 * Computes placements for all ungrouped students by filling smaller groups first.
 * Tie-breaks by group number ascending so results are predictable and fair.
 */
export function computeAutoPlacements(activity: RepGroupActivity): {
  placements: ProposedPlacement[]
  overflow: RosterEntry[]
  finalCounts: Map<number, number>
} {
  const counts = new Map<number, number>()
  for (const group of activity.groups) {
    counts.set(group.id, 0)
  }
  for (const entry of activity.roster) {
    if (entry.groupId !== null && counts.has(entry.groupId)) {
      counts.set(entry.groupId, (counts.get(entry.groupId) ?? 0) + 1)
    }
  }

  const unassigned = activity.roster
    .filter((entry) => entry.groupId === null)
    .sort((a, b) => a.fullName.localeCompare(b.fullName))

  const placements: ProposedPlacement[] = []
  const overflow: RosterEntry[] = []

  for (const student of unassigned) {
    const candidates = activity.groups
      .filter((group) => (counts.get(group.id) ?? 0) < activity.maxGroupSize)
      .sort((a, b) => {
        const diff = (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0)
        return diff !== 0 ? diff : a.groupNumber - b.groupNumber
      })

    if (candidates.length === 0) {
      overflow.push(student)
      continue
    }

    const target = candidates[0]
    counts.set(target.id, (counts.get(target.id) ?? 0) + 1)
    placements.push({
      rosterId: student.id,
      fullName: student.fullName,
      admissionNumber: student.admissionNumber,
      groupId: target.id,
      groupName: target.name,
    })
  }

  return { placements, overflow, finalCounts: counts }
}

/**
 * Parses pasted lines or CSV rows in the format: Full Name, Admission Number
 * Skips header rows and blank lines.
 */
export function parseRosterText(raw: string): { fullName: string; admissionNumber: string }[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const parsed: { fullName: string; admissionNumber: string }[] = []

  for (const line of lines) {
    const parts = line.split(/[,\t;]/).map((part) => part.replace(/^"|"$/g, '').trim())
    if (parts.length < 2) continue

    const first = parts[0]
    const second = parts[1]
    const lowerFirst = first.toLowerCase()
    if (
      parsed.length === 0 &&
      (lowerFirst === 'name' || lowerFirst === 'full name' || lowerFirst === 'student name')
    ) {
      continue
    }

    if (first.length >= 2 && second.length >= 2) {
      parsed.push({ fullName: first, admissionNumber: second })
    }
  }

  return parsed
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildGroupsCsv(activity: RepGroupActivity): string {
  const groupById = new Map(activity.groups.map((g) => [g.id, g]))
  const sorted = [...activity.roster].sort((a, b) => {
    const ga = a.groupId !== null ? (groupById.get(a.groupId)?.groupNumber ?? 9999) : 9999
    const gb = b.groupId !== null ? (groupById.get(b.groupId)?.groupNumber ?? 9999) : 9999
    if (ga !== gb) return ga - gb
    return a.fullName.localeCompare(b.fullName)
  })

  const header = ['Group', 'Full Name', 'Admission Number', 'Joined With Account']
  const rows = sorted.map((entry) => {
    const groupName = entry.groupId !== null ? (groupById.get(entry.groupId)?.name ?? 'Unplaced') : 'Unplaced'
    return [
      escapeCsvCell(groupName),
      escapeCsvCell(entry.fullName),
      escapeCsvCell(entry.admissionNumber),
      entry.hasAccount ? 'Yes' : 'Not yet',
    ].join(',')
  })

  return [header.join(','), ...rows].join('\r\n')
}

export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function formatDeadline(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
