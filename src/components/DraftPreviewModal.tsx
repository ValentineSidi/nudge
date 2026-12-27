import { useState } from 'react'
import { isOfficeEmailPlaceholder } from '../config/university'
import {
  buildDraftBody,
  buildDraftSubject,
  buildGmailComposeUrl,
  buildMailtoUrl,
} from '../lib/emailDraft'
import type { IssueRecord, IssueTopic, Office } from '../types'
import { IconAlert, IconCheck, IconClose, IconCopy, IconMail } from './Icons'

interface DraftPreviewModalProps {
  issue: IssueRecord
  office: Office | undefined
  topic: IssueTopic | undefined
  username: string
  isFollowUp: boolean
  onClose: () => void
  onMarkAsSent: (issue: IssueRecord) => void
}

export function DraftPreviewModal({
  issue,
  office,
  topic,
  username,
  isFollowUp,
  onClose,
  onMarkAsSent,
}: DraftPreviewModalProps) {
  const [copied, setCopied] = useState(false)
  const recipient = office?.email ?? ''
  const isPlaceholder = isOfficeEmailPlaceholder(recipient)
  const subject = buildDraftSubject(issue, topic, isFollowUp)
  const body = buildDraftBody(issue, office, username, isFollowUp)
  const gmailUrl = buildGmailComposeUrl(recipient, subject, body)
  const mailtoUrl = buildMailtoUrl(recipient, subject, body)

  async function handleCopy() {
    const text = `To: ${isPlaceholder ? '(add official office email)' : recipient}\nSubject: ${subject}\n\n${body}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="draft-modal-title" className="modal-title">
            {isFollowUp ? 'Follow-up email draft' : 'Email draft'}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconClose size={20} />
          </button>
        </div>

        <div className="form-stack">
          {isPlaceholder && (
            <div className="notice-yellow">
              <IconAlert size={18} />
              <span>
                The official email for <strong>{office?.name ?? 'this office'}</strong> has not been added yet. The draft opens with a blank recipient so you can enter it yourself.
              </span>
            </div>
          )}

          <div className="draft-box">
            <div className="draft-row">
              <strong>To:</strong> {isPlaceholder ? 'Not set yet' : recipient}
            </div>
            <div className="draft-row">
              <strong>Subject:</strong> {subject}
            </div>
            <pre className="draft-body">{body}</pre>
          </div>

          <div className="action-row">
            <a
              className="btn btn-primary"
              href={gmailUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconMail size={17} />
              Open in Gmail
            </a>
            <a className="btn btn-secondary" href={mailtoUrl}>
              Open mail app
            </a>
            <button type="button" className="btn btn-secondary" onClick={handleCopy}>
              {copied ? <IconCheck size={17} /> : <IconCopy size={17} />}
              {copied ? 'Copied' : 'Copy text'}
            </button>
          </div>

          <p className="field-hint">
            Once you send the email, mark this issue as sent so Nudge counts your days waiting.
          </p>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            {issue.status === 'open' && (
              <button
                type="button"
                className="btn btn-nav"
                onClick={() => {
                  onMarkAsSent(issue)
                  onClose()
                }}
              >
                <IconCheck size={17} />
                Mark as sent
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
