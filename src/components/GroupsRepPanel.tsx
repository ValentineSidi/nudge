import { useState, type ChangeEvent, type FormEvent } from 'react'
import {
  buildGroupsCsv,
  computeAutoPlacements,
  downloadCsvFile,
  formatDeadline,
  parseRosterText,
  toDatetimeLocalValue,
} from '../lib/groups'
import type { ProposedPlacement, RepGroupActivity, RosterEntry } from '../types'
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconCopy,
  IconDownload,
  IconEdit,
  IconLock,
  IconPlus,
  IconTrash,
} from './Icons'

export interface ActivityFormInput {
  title: string
  groupCount: number
  maxGroupSize: number
  deadline: string
}

interface GroupsRepPanelProps {
  activities: RepGroupActivity[]
  busy: boolean
  onCreateActivity: (input: ActivityFormInput) => Promise<string | null>
  onUpdateActivity: (activityId: number, input: ActivityFormInput) => Promise<string | null>
  onImportRoster: (
    activityId: number,
    entries: { fullName: string; admissionNumber: string }[]
  ) => Promise<string | null>
  onUpdateRosterEntry: (
    activityId: number,
    rosterId: number,
    fullName: string,
    admissionNumber: string
  ) => Promise<string | null>
  onMoveStudent: (activityId: number, rosterId: number, groupId: number | null) => Promise<string | null>
  onRenameGroup: (activityId: number, groupId: number, name: string) => Promise<string | null>
  onRemoveRosterEntry: (activityId: number, rosterId: number) => Promise<string | null>
  onConfirmPlacements: (
    activityId: number,
    placements: ProposedPlacement[]
  ) => Promise<string | null>
}

export function GroupsRepPanel({
  activities,
  busy,
  onCreateActivity,
  onUpdateActivity,
  onImportRoster,
  onUpdateRosterEntry,
  onMoveStudent,
  onRenameGroup,
  onRemoveRosterEntry,
  onConfirmPlacements,
}: GroupsRepPanelProps) {
  const [selectedId, setSelectedId] = useState<number | null>(activities[0]?.id ?? null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [inlineError, setInlineError] = useState<string | null>(null)

  // Activity create/edit modal
  const [activityModal, setActivityModal] = useState<'create' | 'edit' | null>(null)
  const [title, setTitle] = useState('')
  const [groupCount, setGroupCount] = useState(4)
  const [maxGroupSize, setMaxGroupSize] = useState(4)
  const [deadlineLocal, setDeadlineLocal] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)

  // Class list import modal
  const [showImport, setShowImport] = useState(false)
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState<string | null>(null)

  // Auto-placement review modal
  const [reviewPlan, setReviewPlan] = useState<{
    placements: ProposedPlacement[]
    overflow: RosterEntry[]
  } | null>(null)

  // Inline edit roster entry
  const [editingEntry, setEditingEntry] = useState<{
    id: number
    fullName: string
    admissionNumber: string
  } | null>(null)

  // Inline rename group
  const [renamingGroup, setRenamingGroup] = useState<{ id: number; name: string } | null>(null)

  const activeActivity =
    activities.find((a) => a.id === selectedId) ?? activities[0] ?? null

  function openCreateModal() {
    const defaultDate = new Date()
    defaultDate.setDate(defaultDate.getDate() + 5)
    setTitle('')
    setGroupCount(4)
    setMaxGroupSize(4)
    setDeadlineLocal(toDatetimeLocalValue(defaultDate.toISOString()))
    setModalError(null)
    setActivityModal('create')
  }

  function openEditModal(activity: RepGroupActivity) {
    setTitle(activity.title)
    setGroupCount(activity.groupCount)
    setMaxGroupSize(activity.maxGroupSize)
    setDeadlineLocal(toDatetimeLocalValue(activity.deadline))
    setModalError(null)
    setActivityModal('edit')
  }

  async function handleSaveActivity(event: FormEvent) {
    event.preventDefault()
    setModalError(null)
    const cleanTitle = title.trim()
    if (cleanTitle.length < 2) {
      setModalError('Enter an activity name.')
      return
    }
    if (!deadlineLocal) {
      setModalError('Choose a deadline date and time.')
      return
    }

    const isoDeadline = new Date(deadlineLocal).toISOString()
    const payload: ActivityFormInput = {
      title: cleanTitle,
      groupCount: Number(groupCount),
      maxGroupSize: Number(maxGroupSize),
      deadline: isoDeadline,
    }

    const err =
      activityModal === 'edit' && activeActivity
        ? await onUpdateActivity(activeActivity.id, payload)
        : await onCreateActivity(payload)

    if (err) {
      setModalError(err)
      return
    }
    setActivityModal(null)
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setImportText(text)
    event.target.value = ''
  }

  async function handleImportSubmit(event: FormEvent) {
    event.preventDefault()
    if (!activeActivity) return
    setImportError(null)

    const entries = parseRosterText(importText)
    if (entries.length === 0) {
      setImportError('Enter at least one line in the format: Full Name, Admission Number')
      return
    }

    const err = await onImportRoster(activeActivity.id, entries)
    if (err) {
      setImportError(err)
      return
    }
    setImportText('')
    setShowImport(false)
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      setCopiedCode(false)
    }
  }

  function handleOpenAutoPlace(activity: RepGroupActivity) {
    setInlineError(null)
    if (!activity.isLocked) {
      setInlineError('Choices must lock after the deadline before placing remaining students.')
      return
    }
    const plan = computeAutoPlacements(activity)
    setReviewPlan({ placements: plan.placements, overflow: plan.overflow })
  }

  function renderRosterRow(activity: RepGroupActivity, entry: RosterEntry) {
    const isEditing = editingEntry?.id === entry.id

    if (isEditing) {
      return (
        <div key={entry.id} className="roster-row">
          <div className="form-row-2">
            <div className="field">
              <label htmlFor={`edit-name-${entry.id}`}>Full name</label>
              <input
                id={`edit-name-${entry.id}`}
                className="input"
                type="text"
                value={editingEntry.fullName}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, fullName: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`edit-adm-${entry.id}`}>Admission number</label>
              <input
                id={`edit-adm-${entry.id}`}
                className="input"
                type="text"
                value={editingEntry.admissionNumber}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, admissionNumber: e.target.value })
                }
              />
            </div>
          </div>
          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={async () => {
                setInlineError(null)
                const err = await onUpdateRosterEntry(
                  activity.id,
                  entry.id,
                  editingEntry.fullName,
                  editingEntry.admissionNumber
                )
                if (err) {
                  setInlineError(err)
                  return
                }
                setEditingEntry(null)
              }}
            >
              Save
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingEntry(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )
    }

    return (
      <div key={entry.id} className="roster-row">
        <div className="roster-row-main">
          <div>
            <div className="roster-row-name">{entry.fullName}</div>
            <div className="roster-row-adm">
              {entry.admissionNumber} / {entry.hasAccount ? 'Joined' : 'Not signed up yet'}
            </div>
          </div>
        </div>

        <div className="roster-row-controls">
          <select
            className="select select-compact"
            aria-label={`Assign group for ${entry.fullName}`}
            value={entry.groupId === null ? '' : String(entry.groupId)}
            disabled={busy}
            onChange={async (e) => {
              setInlineError(null)
              const nextGroupId = e.target.value === '' ? null : Number(e.target.value)
              const err = await onMoveStudent(activity.id, entry.id, nextGroupId)
              if (err) setInlineError(err)
            }}
          >
            <option value="">Unplaced</option>
            {activity.groups.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn-link"
            onClick={() =>
              setEditingEntry({
                id: entry.id,
                fullName: entry.fullName,
                admissionNumber: entry.admissionNumber,
              })
            }
          >
            <IconEdit size={16} />
            Edit
          </button>

          <button
            type="button"
            className="btn-link"
            disabled={busy}
            onClick={async () => {
              setInlineError(null)
              const err = await onRemoveRosterEntry(activity.id, entry.id)
              if (err) setInlineError(err)
            }}
          >
            <IconTrash size={16} />
            Remove
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="form-stack">
      <div className="action-row" style={{ justifyContent: 'space-between' }}>
        {activities.length > 1 ? (
          <div className="field" style={{ minWidth: 220 }}>
            <label htmlFor="rep-activity-select">Activity</label>
            <select
              id="rep-activity-select"
              className="select"
              value={activeActivity?.id ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
            >
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div />
        )}

        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <IconPlus size={18} />
          Create activity
        </button>
      </div>

      {inlineError && (
        <div className="notice-yellow" role="alert">
          <IconAlert size={18} />
          <span>{inlineError}</span>
        </div>
      )}

      {!activeActivity ? (
        <div className="empty-state">
          <h2>No group activities yet</h2>
          <p>Create an activity such as HCI groups to share a join code with your class.</p>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <IconPlus size={18} />
            Create activity
          </button>
        </div>
      ) : (() => {
        const placedCount = activeActivity.roster.filter((r) => r.groupId !== null).length
        const unplaced = activeActivity.roster.filter((r) => r.groupId === null)
        const totalCapacity = activeActivity.groupCount * activeActivity.maxGroupSize

        return (
          <>
            <section className="card">
              <div className="issue-card-top" style={{ marginBottom: 18 }}>
                <div>
                  <h2 className="section-title" style={{ marginBottom: 6 }}>{activeActivity.title}</h2>
                  <p className="field-hint">
                    Max {activeActivity.maxGroupSize} per group / Deadline {formatDeadline(activeActivity.deadline)}
                  </p>
                </div>

                <div className="action-row">
                  <span className="join-code-box" aria-label={`Join code ${activeActivity.joinCode}`}>
                    {activeActivity.joinCode}
                    <button
                      type="button"
                      className="btn-link"
                      style={{ minHeight: 30, padding: 0 }}
                      onClick={() => void handleCopyCode(activeActivity.joinCode)}
                    >
                      {copiedCode ? <IconCheck size={16} /> : <IconCopy size={16} />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                  </span>
                  {activeActivity.isLocked ? (
                    <span className="tag tag-yellow">
                      <IconLock size={16} />
                      Locked
                    </span>
                  ) : (
                    <span className="tag tag-lime">Open</span>
                  )}
                </div>
              </div>

              <div className="totals-grid">
                <div className="total-card">
                  <p className="total-label">Students</p>
                  <p className="total-value">{activeActivity.roster.length}</p>
                </div>
                <div className="total-card is-mint">
                  <p className="total-label">Placed</p>
                  <p className="total-value">{placedCount}</p>
                </div>
                <div className="total-card is-yellow">
                  <p className="total-label">Remaining</p>
                  <p className="total-value">{unplaced.length}</p>
                </div>
                <div className="total-card is-lime">
                  <p className="total-label">Total seats</p>
                  <p className="total-value">{totalCapacity}</p>
                </div>
              </div>

              <div className="action-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || unplaced.length === 0}
                  onClick={() => handleOpenAutoPlace(activeActivity)}
                >
                  Place remaining students
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowImport(true)}>
                  Add class list
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => openEditModal(activeActivity)}>
                  Edit activity
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const csv = buildGroupsCsv(activeActivity)
                    const safeName = activeActivity.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                    downloadCsvFile(`${safeName || 'groups'}.csv`, csv)
                  }}
                >
                  <IconDownload size={17} />
                  Download CSV
                </button>
              </div>
            </section>

            {unplaced.length > 0 && (
              <section className="card">
                <h3 className="section-heading">
                  Unplaced students
                  <span className="tag tag-yellow">{unplaced.length}</span>
                </h3>
                <div>{unplaced.map((entry) => renderRosterRow(activeActivity, entry))}</div>
              </section>
            )}

            <section aria-label="Groups">
              <h3 className="section-heading">Groups</h3>
              <div className="rep-group-cards">
                {activeActivity.groups.map((group) => {
                  const members = activeActivity.roster.filter((r) => r.groupId === group.id)
                  const isFull = members.length >= activeActivity.maxGroupSize
                  const isRenaming = renamingGroup?.id === group.id

                  return (
                    <article key={group.id} className="card">
                      <div className="issue-card-top" style={{ marginBottom: 12 }}>
                        {isRenaming ? (
                          <div className="action-row">
                            <input
                              className="input"
                              style={{ minHeight: 44, maxWidth: 220 }}
                              aria-label="Group name"
                              value={renamingGroup.name}
                              onChange={(e) =>
                                setRenamingGroup({ ...renamingGroup, name: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                const err = await onRenameGroup(
                                  activeActivity.id,
                                  group.id,
                                  renamingGroup.name
                                )
                                if (err) {
                                  setInlineError(err)
                                  return
                                }
                                setRenamingGroup(null)
                              }}
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="action-row">
                            <h4 className="section-title" style={{ margin: 0 }}>{group.name}</h4>
                            <button
                              type="button"
                              className="btn-link"
                              onClick={() => setRenamingGroup({ id: group.id, name: group.name })}
                            >
                              Rename
                            </button>
                          </div>
                        )}

                        <span className={`tag ${isFull ? 'tag-mint' : 'tag-lime'}`}>
                          {members.length} of {activeActivity.maxGroupSize}
                        </span>
                      </div>

                      {members.length === 0 ? (
                        <p className="field-hint">No students in this group yet.</p>
                      ) : (
                        <div>{members.map((entry) => renderRosterRow(activeActivity, entry))}</div>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          </>
        )
      })()}

      {activityModal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActivityModal(null)
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2 id="activity-modal-title" className="modal-title">
                {activityModal === 'create' ? 'Create group activity' : 'Edit activity'}
              </h2>
              <button type="button" className="icon-btn" onClick={() => setActivityModal(null)} aria-label="Close">
                <IconClose size={20} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveActivity} noValidate>
              {modalError && (
                <div className="notice-yellow" role="alert">
                  <IconAlert size={18} />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="field">
                <label htmlFor="act-title">Activity name</label>
                <input
                  id="act-title"
                  className="input"
                  type="text"
                  placeholder="e.g. HCI groups"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="act-count">Number of groups</label>
                  <input
                    id="act-count"
                    className="input"
                    type="number"
                    min={1}
                    max={100}
                    value={groupCount}
                    onChange={(e) => setGroupCount(Number(e.target.value))}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="act-max">Maximum size per group</label>
                  <input
                    id="act-max"
                    className="input"
                    type="number"
                    min={1}
                    max={50}
                    value={maxGroupSize}
                    onChange={(e) => setMaxGroupSize(Number(e.target.value))}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="act-deadline">Deadline</label>
                <input
                  id="act-deadline"
                  className="input"
                  type="datetime-local"
                  value={deadlineLocal}
                  onChange={(e) => setDeadlineLocal(e.target.value)}
                  required
                />
                <p className="field-hint">Student choices lock automatically at this time.</p>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setActivityModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {activityModal === 'create' ? 'Create activity' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImport && activeActivity && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowImport(false)
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2 id="import-modal-title" className="modal-title">Add class list</h2>
              <button type="button" className="icon-btn" onClick={() => setShowImport(false)} aria-label="Close">
                <IconClose size={20} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleImportSubmit} noValidate>
              <p className="field-hint">
                Paste one student per line as <strong>Full Name, Admission Number</strong>, or choose a CSV file. Duplicate admission numbers are skipped automatically.
              </p>

              {importError && (
                <div className="notice-yellow" role="alert">
                  <IconAlert size={18} />
                  <span>{importError}</span>
                </div>
              )}

              <div className="field">
                <label htmlFor="roster-file">Choose a CSV file (optional)</label>
                <input
                  id="roster-file"
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={(e) => void handleImportFile(e)}
                />
              </div>

              <div className="field">
                <label htmlFor="roster-paste">Class list</label>
                <textarea
                  id="roster-paste"
                  className="textarea"
                  placeholder={'Jane Wanjiku, DEMO/101/2026\nDavid Omondi, DEMO/102/2026'}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowImport(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Add students
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reviewPlan && activeActivity && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-plan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewPlan(null)
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2 id="review-plan-title" className="modal-title">Review placements</h2>
              <button type="button" className="icon-btn" onClick={() => setReviewPlan(null)} aria-label="Close">
                <IconClose size={20} />
              </button>
            </div>

            <div className="form-stack">
              <p className="field-hint">
                Smaller groups are filled first so sizes stay balanced. Review the list below before confirming.
              </p>

              {reviewPlan.overflow.length > 0 && (
                <div className="notice-yellow">
                  <IconAlert size={18} />
                  <span>
                    {reviewPlan.overflow.length} student(s) could not fit. Increase the number of groups or maximum size first.
                  </span>
                </div>
              )}

              {reviewPlan.placements.length > 0 && (
                <div className="table-wrap">
                  <table className="data-table" style={{ minWidth: 420 }}>
                    <thead>
                      <tr>
                        <th scope="col">Student</th>
                        <th scope="col">Admission number</th>
                        <th scope="col">Proposed group</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviewPlan.placements.map((item) => (
                        <tr key={item.rosterId}>
                          <td><strong>{item.fullName}</strong></td>
                          <td>{item.admissionNumber}</td>
                          <td>
                            <span className="tag tag-mint">{item.groupName}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setReviewPlan(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || reviewPlan.placements.length === 0}
                  onClick={async () => {
                    const err = await onConfirmPlacements(activeActivity.id, reviewPlan.placements)
                    if (err) {
                      setInlineError(err)
                      return
                    }
                    setReviewPlan(null)
                  }}
                >
                  Confirm placements
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
