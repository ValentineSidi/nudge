import { NUDGE_AFTER_DAYS } from '../config/university'
import type { IssueRecord } from '../types'

const MS_PER_DAY = 1000 * 60 * 60 * 24

function startOfDayUtc(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export function daysBetween(startIso: string, endDate: Date = new Date()): number {
  const start = new Date(startIso)
  if (Number.isNaN(start.getTime())) return 0
  return Math.max(0, Math.floor((startOfDayUtc(endDate) - startOfDayUtc(start)) / MS_PER_DAY))
}

export function getDaysWaiting(issue: IssueRecord): number {
  if (issue.status === 'solved' && issue.solvedAt) {
    return daysBetween(issue.createdAt, new Date(issue.solvedAt))
  }
  if (issue.status === 'sent' && issue.sentAt) {
    return daysBetween(issue.sentAt)
  }
  if (issue.status === 'replied' && issue.repliedAt) {
    return daysBetween(issue.repliedAt)
  }
  return daysBetween(issue.createdAt)
}

export function getTotalDaysSinceReported(issue: IssueRecord): number {
  if (issue.status === 'solved' && issue.solvedAt) {
    return daysBetween(issue.createdAt, new Date(issue.solvedAt))
  }
  return daysBetween(issue.createdAt)
}

export function isNudgeDue(issue: IssueRecord): boolean {
  if (issue.status === 'solved' || issue.status === 'replied') return false
  return getDaysWaiting(issue) >= NUDGE_AFTER_DAYS
}

export function getWaitingLabel(issue: IssueRecord): string {
  const days = getDaysWaiting(issue)
  const unit = days === 1 ? 'day' : 'days'

  if (issue.status === 'solved') {
    return `Solved in ${days} ${unit}`
  }
  if (issue.status === 'replied') {
    return days === 0 ? 'Reply updated today' : `${days} ${unit} since reply`
  }
  if (issue.status === 'sent') {
    return days === 0 ? 'Sent today' : `Waiting ${days} ${unit}`
  }
  return days === 0 ? 'Reported today' : `Open ${days} ${unit}`
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
