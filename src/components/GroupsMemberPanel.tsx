import { useState, type FormEvent } from 'react'
import { formatDeadline, normalizeAdmission } from '../lib/groups'
import type { MemberIdentity, StudentGroupActivity } from '../types'
import { IconAlert, IconClose, IconLock, IconPlus, IconTrash } from './Icons'

interface PreformedMemberDraft {
  fullName: string
  admissionNumber: string
}

interface GroupsMemberPanelProps {
  activities: StudentGroupActivity[]
  savedIdentity: MemberIdentity | null
  busy: boolean
  onJoinActivity: (joinCode: string, fullName: string, admissionNumber: string) => Promise<string | null>
  onPickGroup: (activityId: number, groupId: number) => Promise<string | null>
  onSubmitPreformedGroup: (activityId: number, members: PreformedMemberDraft[]) => Promise<string | null>
}

export function GroupsMemberPanel({
  activities,
  savedIdentity,
  busy,
  onJoinActivity,
  onPickGroup,
  onSubmitPreformedGroup,
}: GroupsMemberPanelProps) {
  const [joinCode, setJoinCode] = useState('')
  const [fullName, setFullName] = useState(savedIdentity?.fullName ?? '')
  const [admissionNumber, setAdmissionNumber] = useState(savedIdentity?.admissionNumber ?? '')
  const [joinError, setJoinError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [preformedFor, setPreformedFor] = useState<StudentGroupActivity | null>(null)
  const [members, setMembers] = useState<PreformedMemberDraft[]>([])
  const [preformedError, setPreformedError] = useState<string | null>(null)

  const effectiveName = fullName || savedIdentity?.fullName || ''
  const effectiveAdm = admissionNumber || savedIdentity?.admissionNumber || ''

  async function handleJoin(event: FormEvent) {
    event.preventDefault()
    setJoinError(null)
    const code = joinCode.trim().toUpperCase()
    const cleanName = effectiveName.trim()
    const cleanAdm = effectiveAdm.trim()

    if (!code) {
      setJoinError('Enter the class join code from your rep.')
      return
    }
    if (cleanName.length < 2) {
      setJoinError('Enter your full name.')
      return
    }
    if (cleanAdm.length < 2) {
      setJoinError('Enter your admission number.')
      return
    }

    const err = await onJoinActivity(code, cleanName, cleanAdm)
    if (err) {
      setJoinError(err)
      return
    }
    setJoinCode('')
  }

  function openPreformed(activity: StudentGroupActivity) {
    setPreformedFor(activity)
    setPreformedError(null)
    const starter: PreformedMemberDraft[] = [
      {
        fullName: savedIdentity?.fullName ?? activity.myFullName ?? '',
        admissionNumber: savedIdentity?.admissionNumber ?? '',
      },
      { fullName: '', admissionNumber: '' },
    ]
    setMembers(starter)
  }

  async function handlePreformedSubmit(event: FormEvent) {
    event.preventDefault()
    if (!preformedFor) return
    setPreformedError(null)

    if (members.length < 1) {
      setPreformedError('Add at least one member.')
      return
    }
    if (members.length > preformedFor.maxGroupSize) {
      setPreformedError(`Too many members. Maximum group size is ${preformedFor.maxGroupSize}.`)
      return
    }

    const seen = new Set<string>()
    for (const member of members) {
      if (member.fullName.trim().length < 2) {
        setPreformedError('Every member needs a full name.')
        return
      }
      const norm = normalizeAdmission(member.admissionNumber)
      if (!norm) {
        setPreformedError('Every member needs an admission number.')
        return
      }
      if (seen.has(norm)) {
        setPreformedError(`Duplicate admission number: ${member.admissionNumber.trim()}.`)
        return
      }
      seen.add(norm)
    }

    const err = await onSubmitPreformedGroup(preformedFor.id, members)
    if (err) {
      setPreformedError(err)
      return
    }
    setPreformedFor(null)
  }

  return (
    <div className="form-stack">
      <section className="card">
        <h2 className="section-title">Join a class activity</h2>
        <p className="field-hint" style={{ marginBottom: 16 }}>
          Enter your name and admission number once. Only your class rep can see admission numbers.
        </p>

        {joinError && (
          <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>
            <IconAlert size={18} />
            <span>{joinError}</span>
          </div>
        )}

        <form className="form-stack" onSubmit={handleJoin} noValidate>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="group-join-code">Join code</label>
              <input
                id="group-join-code"
                className="input"
                type="text"
                placeholder="e.g. HCI428"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
            </div>

            <div className="field">
              <label htmlFor="member-full-name">Full name</label>
              <input
                id="member-full-name"
                className="input"
                type="text"
                placeholder="Your full name"
                value={effectiveName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="member-adm-no">Admission number</label>
            <input
              id="member-adm-no"
              className="input"
              type="text"
              placeholder="Your admission number"
              value={effectiveAdm}
              onChange={(e) => setAdmissionNumber(e.target.value)}
            />
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Join class
            </button>
          </div>
        </form>
      </section>

      {actionError && (
        <div className="notice-yellow" role="alert">
          <IconAlert size={18} />
          <span>{actionError}</span>
        </div>
      )}

      {activities.length === 0 ? (
        <div className="empty-state">
          <h2>No group activities yet</h2>
          <p>Ask your class rep for the join code to pick your group.</p>
        </div>
      ) : (
        activities.map((activity) => {
          const myGroup = activity.groups.find((g) => g.id === activity.myGroupId) ?? null
          const hasEmptyGroup = activity.groups.some((g) => g.memberCount === 0)

          return (
            <section key={activity.id} className="card" aria-label={activity.title}>
              <div className="issue-card-top" style={{ marginBottom: 16 }}>
                <div>
                  <h2 className="section-title" style={{ marginBottom: 4 }}>{activity.title}</h2>
                  <p className="field-hint">
                    Up to {activity.maxGroupSize} per group / {activity.groupCount} groups
                  </p>
                </div>

                {activity.isLocked ? (
                  <span className="tag tag-yellow">
                    <IconLock size={16} />
                    Choices locked
                  </span>
                ) : (
                  <span className="tag tag-lime">
                    Open until {formatDeadline(activity.deadline)}
                  </span>
                )}
              </div>

              {myGroup ? (
                <div className="card-soft" style={{ marginBottom: 20 }}>
                  <p style={{ margin: '0 0 10px', fontWeight: 800 }}>
                    Your group: {myGroup.name}
                  </p>
                  <p className="field-hint" style={{ marginBottom: 10 }}>Teammates</p>
                  <ul className="teammate-list">
                    {activity.teammates.map((mate, idx) => (
                      <li key={`${mate.fullName}-${idx}`} className={`teammate-chip ${mate.isYou ? 'is-you' : ''}`}>
                        {mate.fullName}{mate.isYou ? ' (You)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="notice-yellow" style={{ marginBottom: 20 }}>
                  <IconAlert size={18} />
                  <span>
                    {activity.isLocked
                      ? 'You do not have a group yet. Your class rep will place remaining students.'
                      : 'You have not picked a group yet. Choose any group with open space below.'}
                  </span>
                </div>
              )}

              {!activity.isLocked && (
                <>
                  <p className="field-hint" style={{ fontWeight: 700, marginBottom: 10 }}>
                    {myGroup ? 'Switch to another group with space' : 'Pick a group with space'}
                  </p>
                  <div className="group-slot-grid" style={{ marginBottom: 18 }}>
                    {activity.groups.map((group) => {
                      const isMine = group.id === activity.myGroupId
                      const isFull = group.memberCount >= activity.maxGroupSize && !isMine

                      return (
                        <button
                          key={group.id}
                          type="button"
                          disabled={busy || isFull || isMine}
                          className={`group-slot-btn ${isMine ? 'is-mine' : ''}`}
                          onClick={async () => {
                            setActionError(null)
                            const err = await onPickGroup(activity.id, group.id)
                            if (err) setActionError(err)
                          }}
                        >
                          <span className="group-slot-name">{group.name}</span>
                          <span className="group-slot-count">
                            {isMine
                              ? 'Your group'
                              : isFull
                                ? 'Full'
                                : `${group.memberCount} of ${activity.maxGroupSize}`}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy || !hasEmptyGroup}
                      onClick={() => openPreformed(activity)}
                    >
                      We already have a group
                    </button>
                    {!hasEmptyGroup && (
                      <p className="field-hint" style={{ marginTop: 8 }}>
                        No empty groups are left. Pick a group with space above or ask your rep.
                      </p>
                    )}
                  </div>
                </>
              )}
            </section>
          )
        })
      )}

      {preformedFor && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preformed-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreformedFor(null)
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2 id="preformed-title" className="modal-title">Register an existing group</h2>
              <button type="button" className="icon-btn" onClick={() => setPreformedFor(null)} aria-label="Close">
                <IconClose size={20} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handlePreformedSubmit} noValidate>
              <p className="field-hint">
                Your group will be placed in the first empty group. Maximum size: {preformedFor.maxGroupSize} members. Include your own name and admission number.
              </p>

              {preformedError && (
                <div className="notice-yellow" role="alert">
                  <IconAlert size={18} />
                  <span>{preformedError}</span>
                </div>
              )}

              {members.map((member, index) => (
                <div key={index} className="member-row-grid">
                  <div className="field">
                    <label htmlFor={`pm-name-${index}`}>Member {index + 1} full name</label>
                    <input
                      id={`pm-name-${index}`}
                      className="input"
                      type="text"
                      value={member.fullName}
                      onChange={(e) => {
                        const value = e.target.value
                        setMembers((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, fullName: value } : item))
                        )
                      }}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`pm-adm-${index}`}>Admission number</label>
                    <input
                      id={`pm-adm-${index}`}
                      className="input"
                      type="text"
                      value={member.admissionNumber}
                      onChange={(e) => {
                        const value = e.target.value
                        setMembers((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, admissionNumber: value } : item))
                        )
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={members.length <= 1}
                    onClick={() => setMembers((prev) => prev.filter((_, i) => i !== index))}
                    aria-label={`Remove member ${index + 1}`}
                  >
                    <IconTrash size={16} />
                  </button>
                </div>
              ))}

              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={members.length >= preformedFor.maxGroupSize}
                  onClick={() => setMembers((prev) => [...prev, { fullName: '', admissionNumber: '' }])}
                >
                  <IconPlus size={16} />
                  Add member ({members.length} of {preformedFor.maxGroupSize})
                </button>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setPreformedFor(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Submit group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
