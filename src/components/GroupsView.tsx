import { useState } from 'react'
import type {
  MemberIdentity,
  ProposedPlacement,
  RepGroupActivity,
  StudentGroupActivity,
} from '../types'
import { GroupsMemberPanel } from './GroupsMemberPanel'
import { GroupsRepPanel, type ActivityFormInput } from './GroupsRepPanel'

interface GroupsViewProps {
  isDemo: boolean
  isClassRep: boolean
  loading: boolean
  busy: boolean
  studentActivities: StudentGroupActivity[]
  repActivities: RepGroupActivity[]
  savedIdentity: MemberIdentity | null
  demoDeadlineLocked: boolean
  onToggleDemoDeadline: () => void
  onJoinActivity: (joinCode: string, fullName: string, admissionNumber: string) => Promise<string | null>
  onPickGroup: (activityId: number, groupId: number) => Promise<string | null>
  onSubmitPreformedGroup: (
    activityId: number,
    members: { fullName: string; admissionNumber: string }[]
  ) => Promise<string | null>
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

export function GroupsView({
  isDemo,
  isClassRep,
  loading,
  busy,
  studentActivities,
  repActivities,
  savedIdentity,
  demoDeadlineLocked,
  onToggleDemoDeadline,
  onJoinActivity,
  onPickGroup,
  onSubmitPreformedGroup,
  onCreateActivity,
  onUpdateActivity,
  onImportRoster,
  onUpdateRosterEntry,
  onMoveStudent,
  onRenameGroup,
  onRemoveRosterEntry,
  onConfirmPlacements,
}: GroupsViewProps) {
  const [viewMode, setViewMode] = useState<'student' | 'rep'>(isClassRep ? 'rep' : 'student')
  const showRepToggle = isClassRep || isDemo

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Groups</h1>
          <p className="page-subtitle">
            {viewMode === 'rep'
              ? 'Create activities, manage the class list, and download final groups.'
              : 'Join with a class code, pick a group before the deadline, and see your teammates.'}
          </p>
        </div>

        {showRepToggle && (
          <div className="segmented" role="group" aria-label="Switch Groups view">
            <button
              type="button"
              className={`segmented-btn ${viewMode === 'student' ? 'is-active' : ''}`}
              aria-pressed={viewMode === 'student'}
              onClick={() => setViewMode('student')}
            >
              Student view
            </button>
            <button
              type="button"
              className={`segmented-btn ${viewMode === 'rep' ? 'is-active' : ''}`}
              aria-pressed={viewMode === 'rep'}
              onClick={() => setViewMode('rep')}
            >
              Rep view
            </button>
          </div>
        )}
      </div>

      {isDemo && (
        <div className="demo-switch-bar">
          <span>
            <strong>Demo controls:</strong> fake names and admission numbers only.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleDemoDeadline}>
            {demoDeadlineLocked ? 'Switch to before deadline' : 'Simulate deadline passed'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="card-soft">Loading groups...</div>
      ) : viewMode === 'rep' && isClassRep ? (
        <GroupsRepPanel
          activities={repActivities}
          busy={busy}
          onCreateActivity={onCreateActivity}
          onUpdateActivity={onUpdateActivity}
          onImportRoster={onImportRoster}
          onUpdateRosterEntry={onUpdateRosterEntry}
          onMoveStudent={onMoveStudent}
          onRenameGroup={onRenameGroup}
          onRemoveRosterEntry={onRemoveRosterEntry}
          onConfirmPlacements={onConfirmPlacements}
        />
      ) : (
        <GroupsMemberPanel
          activities={studentActivities}
          savedIdentity={savedIdentity}
          busy={busy}
          onJoinActivity={onJoinActivity}
          onPickGroup={onPickGroup}
          onSubmitPreformedGroup={onSubmitPreformedGroup}
        />
      )}
    </div>
  )
}
