import { isOfficeEmailPlaceholder } from '../config/university'
import { formatShortDate, getDaysWaiting } from './dates'
import type { IssueRecord, IssueTopic, Office } from '../types'

export function buildDraftSubject(issue: IssueRecord, topic: IssueTopic | undefined, isFollowUp: boolean): string {
  const topicText = topic?.label ?? 'Student issue'
  const prefix = isFollowUp ? 'Follow-up: ' : ''
  return `${prefix}${issue.title} (${topicText})`
}

export function buildDraftBody(
  issue: IssueRecord,
  office: Office | undefined,
  username: string,
  isFollowUp: boolean
): string {
  const officeName = office?.name ?? 'University Office'
  const reportedDate = formatShortDate(issue.createdAt)
  const daysWaiting = getDaysWaiting(issue)
  const dayWord = daysWaiting === 1 ? 'day' : 'days'

  const lines: string[] = [`Dear ${officeName},`, '']

  if (isFollowUp) {
    lines.push(
      `I am writing to politely follow up on the issue I reported on ${reportedDate}. It has been ${daysWaiting} ${dayWord} and I have not received a final update yet.`
    )
  } else {
    lines.push(`I am writing to report the following issue and ask for your assistance:`)
  }

  lines.push(
    '',
    `Summary: ${issue.title}`,
    '',
    issue.details.trim(),
    '',
    'Please let me know if you need my registration number, unit code, or supporting documents.',
    '',
    'Thank you for your help,',
    username || 'Student'
  )

  return lines.join('\n')
}

export function buildGmailComposeUrl(to: string, subject: string, body: string): string {
  const recipient = isOfficeEmailPlaceholder(to) ? '' : to.trim()
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: recipient,
    su: subject,
    body,
  })
  return `https://mail.google.com/mail/?${params.toString()}`
}

export function buildMailtoUrl(to: string, subject: string, body: string): string {
  const recipient = isOfficeEmailPlaceholder(to) ? '' : to.trim()
  const params = new URLSearchParams({
    subject,
    body,
  })
  return `mailto:${encodeURIComponent(recipient)}?${params.toString().replace(/\+/g, '%20')}`
}
