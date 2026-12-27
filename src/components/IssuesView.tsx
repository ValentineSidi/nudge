import { useState } from 'react'
import { NUDGE_AFTER_DAYS } from '../config/university'
import { formatShortDate, getWaitingLabel, isNudgeDue } from '../lib/dates'
import { STATUS_OPTIONS, type IssueRecord, type IssueStatus, type IssueTopic, type Office } from '../types'
import { IconMail, IconPlus, IconTrash } from './Icons'

interface IssuesViewProps {
  issues: IssueRecord[]
  offices: Office[]
  topics: IssueTopic[]
  busyIssueId: number | null
  onOpenReport: () => void
  onOpenDraft: (issue: IssueRecord, isFollowUp: boolean) => void
  onUpdateStatus: (issue: IssueRecord, nextStatus: IssueStatus) => void
  onDeleteIssue: (issueId: number) => void
}

export function IssuesView({
  issues,
  offices,
  topics,
  busyIssueId,
  onOpenReport,
  onOpenDraft,
  onUpdateStatus,
  onDeleteIssue,
}: IssuesViewProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const officeBySlug = new Map(offices.map((o) => [o.slug, o]))
  const topicByKey = new Map(topics.map((t) => [t.key, t]))

  const needsAction = issues.filter(
    (issue) => issue.status === 'open' || (issue.status === 'sent' && isNudgeDue(issue))
  )
  const waiting = issues.filter(
    (issue) => (issue.status === 'sent' && !isNudgeDue(issue)) || issue.status === 'replied'
  )
  const solved = issues.filter((issue) => issue.status === 'solved')

  function renderCard(issue: IssueRecord, bucket: 'action' | 'waiting' | 'solved') {
    const office = officeBySlug.get(issue.officeSlug)
    const topic = topicByKey.get(issue.topicKey)
    const overdue = isNudgeDue(issue)
    const isExpanded = expandedId === issue.id
    const isBusy = busyIssueId === issue.id

    const tagClass =
      bucket === 'action' ? 'tag tag-yellow' : bucket === 'waiting' ? 'tag tag-lime' : 'tag tag-mint'

    const badgeText =
      bucket === 'action' && overdue
        ? `${getWaitingLabel(issue)} (${NUDGE_AFTER_DAYS}+ days)`
        : getWaitingLabel(issue)

    return (
      <article key={issue.id} className="issue-card">
        <div className="issue-card-top">
          <div>
            <p className="issue-meta">
              {office?.name ?? issue.officeSlug} / {topic?.label ?? issue.topicKey}
            </p>
            <h3 className="issue-title">{issue.title}</h3>
          </div>
          <span className={tagClass}>{badgeText}</span>
        </div>

        <div className="issue-footer">
          {bucket === 'action' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenDraft(issue, overdue)}
            >
              <IconMail size={16} />
              {overdue ? 'Send follow-up' : 'Open email draft'}
            </button>
          )}

          {bucket === 'waiting' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy}
              onClick={() => onUpdateStatus(issue, 'solved')}
            >
              Mark as solved
            </button>
          )}

          {bucket === 'solved' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setExpandedId(isExpanded ? null : issue.id)}
            >
              {isExpanded ? 'Hide summary' : 'View summary'}
            </button>
          )}

          <button
            type="button"
            className="btn-link"
            aria-expanded={isExpanded}
            onClick={() => setExpandedId(isExpanded ? null : issue.id)}
          >
            {isExpanded ? 'Hide details' : 'Details and status'}
          </button>
        </div>

        {isExpanded && (
          <div className="issue-expanded">
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{issue.details}</p>

            <p className="field-hint">
              Reported {formatShortDate(issue.createdAt)}
              {issue.sentAt ? ` / Sent ${formatShortDate(issue.sentAt)}` : ''}
              {issue.repliedAt ? ` / Replied ${formatShortDate(issue.repliedAt)}` : ''}
              {issue.solvedAt ? ` / Solved ${formatShortDate(issue.solvedAt)}` : ''}
            </p>

            <div>
              <p className="field-hint" style={{ fontWeight: 700, marginBottom: 8 }}>
                Change status
              </p>
              <div className="status-stepper" role="group" aria-label={`Status for ${issue.title}`}>
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isBusy}
                    className={`status-btn ${issue.status === option.value ? 'is-current' : ''}`}
                    aria-pressed={issue.status === option.value}
                    onClick={() => {
                      if (issue.status !== option.value) {
                        onUpdateStatus(issue, option.value)
                      }
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="action-row" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn-link"
                onClick={() => onOpenDraft(issue, overdue)}
              >
                <IconMail size={16} />
                Open email draft
              </button>

              {confirmDeleteId === issue.id ? (
                <div className="confirm-row">
                  <span>Remove this issue?</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-warning"
                    disabled={isBusy}
                    onClick={() => {
                      onDeleteIssue(issue.id)
                      setConfirmDeleteId(null)
                    }}
                  >
                    Yes, remove
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-link"
                  disabled={isBusy}
                  onClick={() => setConfirmDeleteId(issue.id)}
                >
                  <IconTrash size={16} />
                  Delete
                </button>
              )}
            </div>
          </div>
        )}
      </article>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My issues</h1>
          <p className="page-subtitle">
            Only you can read the reports listed on this page.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenReport}>
          <IconPlus size={18} />
          Report my own issue
        </button>
      </div>

      {issues.length === 0 ? (
        <div className="empty-state">
          <h2>No issues yet</h2>
          <p>
            Add an unanswered issue to get a ready email draft and keep track of how long you wait.
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenReport}>
            <IconPlus size={18} />
            Report my own issue
          </button>
        </div>
      ) : (
        <>
          <section className="issue-section" aria-label="Needs action">
            <h2 className="section-heading">
              Needs action
              <span className="tag tag-yellow">{needsAction.length}</span>
            </h2>
            {needsAction.length === 0 ? (
              <p className="issue-section-empty">Nothing needs action right now.</p>
            ) : (
              <div className="issue-grid">
                {needsAction.map((issue) => renderCard(issue, 'action'))}
              </div>
            )}
          </section>

          <section className="issue-section" aria-label="Waiting">
            <h2 className="section-heading">
              Waiting
              <span className="tag tag-lime">{waiting.length}</span>
            </h2>
            {waiting.length === 0 ? (
              <p className="issue-section-empty">No issues are waiting on a reply.</p>
            ) : (
              <div className="issue-grid">
                {waiting.map((issue) => renderCard(issue, 'waiting'))}
              </div>
            )}
          </section>

          <section className="issue-section" aria-label="Solved">
            <h2 className="section-heading">
              Solved
              <span className="tag tag-mint">{solved.length}</span>
            </h2>
            {solved.length === 0 ? (
              <p className="issue-section-empty">No solved issues yet.</p>
            ) : (
              <div className="issue-grid">
                {solved.map((issue) => renderCard(issue, 'solved'))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
