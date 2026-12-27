import { useState, type FormEvent } from 'react'
import { isOfficeEmailPlaceholder } from '../config/university'
import type { IssueTopic, Office } from '../types'
import { IconAlert, IconClose } from './Icons'

export interface NewIssueInput {
  officeSlug: string
  topicKey: string
  title: string
  details: string
}

interface ReportIssueModalProps {
  offices: Office[]
  topics: IssueTopic[]
  submitting: boolean
  onClose: () => void
  onSubmit: (input: NewIssueInput) => Promise<void>
}

export function ReportIssueModal({
  offices,
  topics,
  submitting,
  onClose,
  onSubmit,
}: ReportIssueModalProps) {
  const defaultOffice = offices[0]?.slug ?? 'registrar'
  const matchingDefaults = topics.filter((t) => t.officeSlug === defaultOffice)

  const [officeSlug, setOfficeSlug] = useState(defaultOffice)
  const [topicKey, setTopicKey] = useState(matchingDefaults[0]?.key ?? topics[0]?.key ?? 'other-issue')
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [error, setError] = useState<string | null>(null)

  const selectedOffice = offices.find((o) => o.slug === officeSlug)
  const officeTopics = topics.filter((t) => t.officeSlug === officeSlug)
  const otherTopic = topics.find((t) => t.key === 'other-issue')
  const topicChoices =
    otherTopic && !officeTopics.some((t) => t.key === otherTopic.key)
      ? [...officeTopics, otherTopic]
      : officeTopics

  function handleOfficeChange(nextSlug: string) {
    setOfficeSlug(nextSlug)
    const firstTopic = topics.find((t) => t.officeSlug === nextSlug)
    if (firstTopic) {
      setTopicKey(firstTopic.key)
    } else if (otherTopic) {
      setTopicKey(otherTopic.key)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    const cleanTitle = title.trim()
    const cleanDetails = details.trim()

    if (cleanTitle.length < 3 || cleanTitle.length > 120) {
      setError('Write a short summary between 3 and 120 characters.')
      return
    }
    if (cleanDetails.length < 10 || cleanDetails.length > 2000) {
      setError('Add a bit more detail (between 10 and 2000 characters) so the office can help.')
      return
    }

    await onSubmit({
      officeSlug,
      topicKey,
      title: cleanTitle,
      details: cleanDetails,
    })
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="report-modal-title" className="modal-title">Report an issue</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconClose size={20} />
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="notice-yellow" role="alert">
              <IconAlert size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="issue-office">University office</label>
            <select
              id="issue-office"
              className="select"
              value={officeSlug}
              onChange={(e) => handleOfficeChange(e.target.value)}
            >
              {offices.map((office) => (
                <option key={office.slug} value={office.slug}>
                  {office.name}
                </option>
              ))}
            </select>
            {selectedOffice && (
              <p className="field-hint">{selectedOffice.description}</p>
            )}
          </div>

          {selectedOffice && isOfficeEmailPlaceholder(selectedOffice.email) && (
            <div className="notice-yellow">
              <IconAlert size={18} />
              <span>
                The official email for this office has not been added yet. You can still save the report and preview the draft.
              </span>
            </div>
          )}

          <div className="field">
            <label htmlFor="issue-topic">Topic</label>
            <select
              id="issue-topic"
              className="select"
              value={topicKey}
              onChange={(e) => setTopicKey(e.target.value)}
            >
              {topicChoices.map((topic) => (
                <option key={topic.key} value={topic.key}>
                  {topic.label}
                </option>
              ))}
            </select>
            <p className="field-hint">
              Your written summary and details stay private.
            </p>
          </div>

          <div className="field">
            <label htmlFor="issue-title">Short summary</label>
            <input
              id="issue-title"
              className="input"
              type="text"
              maxLength={120}
              placeholder="e.g. Missing CAT mark for Introduction to Economics"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="issue-details">What happened and what do you need?</label>
            <textarea
              id="issue-details"
              className="textarea"
              maxLength={2000}
              placeholder="Add dates, unit code, or reference numbers that help the office reply faster."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
            />
            <p className="field-hint">{details.length} / 2000 characters</p>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save and preview email'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
