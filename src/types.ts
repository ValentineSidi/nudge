export type IssueStatus = 'open' | 'sent' | 'replied' | 'solved'

export type AppMode = 'live' | 'demo'

export type AppTab = 'issues' | 'groups' | 'class' | 'class-rep' | 'account'

export interface Office {
  slug: string
  name: string
  email: string
  description: string
}

export interface IssueTopic {
  key: string
  officeSlug: string
  category: string
  label: string
}

export interface IssueRecord {
  id: number
  officeSlug: string
  topicKey: string
  title: string
  details: string
  status: IssueStatus
  createdAt: string
  sentAt: string | null
  repliedAt: string | null
  solvedAt: string | null
  updatedAt: string
}

export interface ClassRepCount {
  officeSlug: string
  officeName: string
  topicKey: string
  topicLabel: string
  category: string
  studentCount: number
  activeCount: number
  repliedCount: number
  solvedCount: number
  avgDaysWaiting: number
  maxDaysWaiting: number
}

export interface UserProfile {
  id: string
  email: string
  username: string
  emailVerified: boolean
}

export interface MemberIdentity {
  fullName: string
  admissionNumber: string
}

export interface GroupSummary {
  id: number
  groupNumber: number
  name: string
  memberCount: number
}

export interface Teammate {
  fullName: string
  isYou: boolean
}

export interface StudentGroupActivity {
  id: number
  title: string
  joinCode: string
  groupCount: number
  maxGroupSize: number
  deadline: string
  isLocked: boolean
  myGroupId: number | null
  myFullName: string
  groups: GroupSummary[]
  teammates: Teammate[]
}

export type RosterSource = 'self' | 'preformed' | 'rep'

export interface RosterEntry {
  id: number
  fullName: string
  admissionNumber: string
  groupId: number | null
  source: RosterSource
  hasAccount: boolean
}

export interface RepGroup {
  id: number
  groupNumber: number
  name: string
}

export interface RepGroupActivity {
  id: number
  title: string
  joinCode: string
  groupCount: number
  maxGroupSize: number
  deadline: string
  isLocked: boolean
  placementsConfirmedAt: string | null
  groups: RepGroup[]
  roster: RosterEntry[]
}

export interface ProposedPlacement {
  rosterId: number
  fullName: string
  admissionNumber: string
  groupId: number
  groupName: string
}

export const STATUS_OPTIONS: { value: IssueStatus; label: string; description: string }[] = [
  { value: 'open', label: 'Open', description: 'Logged, email not sent yet' },
  { value: 'sent', label: 'Sent', description: 'Email sent, waiting for reply' },
  { value: 'replied', label: 'Replied', description: 'Office responded, still in progress' },
  { value: 'solved', label: 'Solved', description: 'Issue resolved' },
]

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,23}$/
