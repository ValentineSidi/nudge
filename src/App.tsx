import { useCallback, useEffect, useMemo, useState } from 'react'
import { ISSUE_TOPICS, UNIVERSITY_OFFICES } from './config/university'
import {
  createInitialDemoGroupActivities,
  createInitialDemoIssues,
  DEMO_CLASS_REP_COUNTS,
  DEMO_EMAIL,
  DEMO_MEMBER_IDENTITY,
  DEMO_USERNAME,
} from './data/demoData'
import { AboutView } from './components/AboutView'
import { AccountView } from './components/AccountView'
import { AuthView, type AuthScreen } from './components/AuthView'
import { ClassRepView } from './components/ClassRepView'
import { ClassView } from './components/ClassView'
import { resetClassDemo } from './lib/classData'
import { OfficeEmails } from './components/OfficeEmails'
import { DraftPreviewModal } from './components/DraftPreviewModal'
import { GroupsView } from './components/GroupsView'
import type { ActivityFormInput } from './components/GroupsRepPanel'
import { IconGrid, IconList, IconUser, IconUsers } from './components/Icons'
import { IssuesView } from './components/IssuesView'
import { ReportIssueModal, type NewIssueInput } from './components/ReportIssueModal'
import { friendlyDataError, getBackend, isBackendConfigured } from './lib/backend'
import { generateDemoJoinCode, normalizeAdmission } from './lib/groups'
import type {
  AppMode,
  AppTab,
  ClassRepCount,
  IssueRecord,
  IssueStatus,
  IssueTopic,
  MemberIdentity,
  Office,
  ProposedPlacement,
  RepGroupActivity,
  RosterEntry,
  StudentGroupActivity,
  UserProfile,
} from './types'

const DEMO_ISSUES_KEY = 'nudge_demo_issues_v2'
const DEMO_GROUPS_KEY = 'nudge_demo_groups_v1'
const PENDING_USERNAME_KEY = 'nudge_pending_username'

interface ToastState {
  message: string
  isWarning?: boolean
}

function loadDemoIssues(): IssueRecord[] {
  try {
    const raw = window.sessionStorage.getItem(DEMO_ISSUES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall back to sample issues.
  }
  return createInitialDemoIssues()
}

function loadDemoGroups(): RepGroupActivity[] {
  try {
    const raw = window.sessionStorage.getItem(DEMO_GROUPS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall back to sample group activity.
  }
  return createInitialDemoGroupActivities()
}

function mapIssueRow(row: Record<string, unknown>): IssueRecord {
  return {
    id: Number(row.id),
    officeSlug: String(row.office_slug),
    topicKey: String(row.topic_key),
    title: String(row.title),
    details: String(row.details),
    status: row.status as IssueStatus,
    createdAt: String(row.created_at),
    sentAt: row.sent_at ? String(row.sent_at) : null,
    repliedAt: row.replied_at ? String(row.replied_at) : null,
    solvedAt: row.solved_at ? String(row.solved_at) : null,
    updatedAt: String(row.updated_at),
  }
}

export default function App() {
  const [checkingSession, setCheckingSession] = useState(isBackendConfigured())
  const [mode, setMode] = useState<AppMode | null>(null)
  const [publicScreen, setPublicScreen] = useState<'about' | AuthScreen>('about')
  const [activeTab, setActiveTab] = useState<AppTab>('issues')
  const [user, setUser] = useState<UserProfile | null>(null)

  const [offices, setOffices] = useState<Office[]>(UNIVERSITY_OFFICES)
  const [topics, setTopics] = useState<IssueTopic[]>(ISSUE_TOPICS)
  const [issues, setIssues] = useState<IssueRecord[]>([])
  const [busyIssueId, setBusyIssueId] = useState<number | null>(null)

  const [showReportModal, setShowReportModal] = useState(false)
  const [savingIssue, setSavingIssue] = useState(false)
  const [draftModal, setDraftModal] = useState<{ issue: IssueRecord; isFollowUp: boolean } | null>(null)

  const [isClassRep, setIsClassRep] = useState(false)
  const [repLoading, setRepLoading] = useState(false)
  const [repError, setRepError] = useState<string | null>(null)
  const [repCounts, setRepCounts] = useState<ClassRepCount[]>([])

  // Groups state
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [groupsBusy, setGroupsBusy] = useState(false)
  const [savedIdentity, setSavedIdentity] = useState<MemberIdentity | null>(null)
  const [liveStudentActivities, setLiveStudentActivities] = useState<StudentGroupActivity[]>([])
  const [demoGroups, setDemoGroups] = useState<RepGroupActivity[]>([])
  const [demoIdentity, setDemoIdentity] = useState<MemberIdentity>(DEMO_MEMBER_IDENTITY)
  const [demoDeadlineLocked, setDemoDeadlineLocked] = useState(false)

  const [toast, setToast] = useState<ToastState | null>(null)

  const showToast = useCallback((message: string, isWarning = false) => {
    setToast({ message, isWarning })
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current))
    }, 3500)
  }, [])

  const saveDemoIssues = (items: IssueRecord[]) => {
    setIssues(items)
    try {
      window.sessionStorage.setItem(DEMO_ISSUES_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage errors.
    }
  }

  const saveDemoGroups = (items: RepGroupActivity[]) => {
    setDemoGroups(items)
    try {
      window.sessionStorage.setItem(DEMO_GROUPS_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage errors.
    }
  }

  const loadLiveGroups = useCallback(async (repAllowed: boolean) => {
    if (!isBackendConfigured()) return
    setGroupsLoading(true)
    const backend = getBackend()

    const [identityRes, studentActRes] = await Promise.all([
      backend.rpc('get_my_member_identity'),
      backend.rpc('get_my_group_activities'),
    ])

    if (!identityRes.error && Array.isArray(identityRes.data) && identityRes.data[0]) {
      const row = identityRes.data[0] as Record<string, unknown>
      setSavedIdentity({
        fullName: String(row.full_name),
        admissionNumber: String(row.admission_number),
      })
    }

    if (!studentActRes.error && Array.isArray(studentActRes.data)) {
      setLiveStudentActivities(studentActRes.data as StudentGroupActivity[])
    }

    if (repAllowed) {
      const listRes = await backend.rpc('rep_list_activities')
      if (!listRes.error && Array.isArray(listRes.data)) {
        const details = await Promise.all(
          listRes.data.map(async (item: Record<string, unknown>) => {
            const detailRes = await backend.rpc('rep_get_activity_detail', {
              p_activity_id: Number(item.id),
            })
            return detailRes.error ? null : (detailRes.data as RepGroupActivity)
          })
        )
        setDemoGroups(details.filter((item): item is RepGroupActivity => item !== null))
      }
    }

    setGroupsLoading(false)
  }, [])

  const loadLiveClassRep = useCallback(async () => {
    if (!isBackendConfigured()) return false
    setRepLoading(true)
    setRepError(null)
    const backend = getBackend()

    const { data: repRow, error: repCheckError } = await backend
      .from('class_reps')
      .select('user_id')
      .maybeSingle()

    if (repCheckError || !repRow) {
      setIsClassRep(false)
      setRepCounts([])
      if (repCheckError) setRepError(friendlyDataError(repCheckError))
      setRepLoading(false)
      return false
    }

    setIsClassRep(true)
    const { data: rpcRows, error: rpcError } = await backend.rpc('class_rep_issue_counts')
    if (rpcError) {
      setRepError(friendlyDataError(rpcError))
      setRepCounts([])
    } else if (Array.isArray(rpcRows)) {
      setRepCounts(
        rpcRows.map((row: Record<string, unknown>) => ({
          officeSlug: String(row.office_slug),
          officeName: String(row.office_name),
          topicKey: String(row.topic_key),
          topicLabel: String(row.topic_label),
          category: String(row.category),
          studentCount: Number(row.student_count),
          activeCount: Number(row.active_count),
          repliedCount: Number(row.replied_count),
          solvedCount: Number(row.solved_count),
          avgDaysWaiting: Number(row.avg_days_waiting),
          maxDaysWaiting: Number(row.max_days_waiting ?? row.avg_days_waiting ?? 0),
        }))
      )
    }
    setRepLoading(false)
    return true
  }, [])

  const hydrateLiveSession = useCallback(async (explicitUsername?: string) => {
    if (!isBackendConfigured()) {
      setCheckingSession(false)
      return
    }

    const backend = getBackend()
    const { data: sessionData, error: sessionError } = await backend.auth.getSession()
    const session = sessionData?.session

    if (sessionError || !session?.user) {
      setMode(null)
      setUser(null)
      setCheckingSession(false)
      return
    }

    const authUser = session.user
    const storedPending =
      explicitUsername ?? window.sessionStorage.getItem(PENDING_USERNAME_KEY) ?? undefined
    const fallbackUsername = storedPending || (authUser.name ? authUser.name.toLowerCase() : 'student')

    const { data: existingProfile } = await backend
      .from('profiles')
      .select('username')
      .eq('id', authUser.id)
      .maybeSingle()

    let finalUsername = existingProfile?.username ? String(existingProfile.username) : fallbackUsername

    if (!existingProfile && storedPending) {
      const { error: profileError } = await backend.from('profiles').upsert(
        { id: authUser.id, username: storedPending },
        { onConflict: 'id' }
      )
      if (!profileError) {
        finalUsername = storedPending
        window.sessionStorage.removeItem(PENDING_USERNAME_KEY)
      }
    }

    const [officesRes, topicsRes, issuesRes] = await Promise.all([
      backend.from('offices').select('slug, name, email, description').order('sort_order', { ascending: true }),
      backend.from('issue_topics').select('key, office_slug, category, label').order('sort_order', { ascending: true }),
      backend
        .from('issues')
        .select('id, office_slug, topic_key, title, details, status, created_at, sent_at, replied_at, solved_at, updated_at')
        .order('created_at', { ascending: false }),
    ])

    if (!officesRes.error && Array.isArray(officesRes.data) && officesRes.data.length > 0) {
      setOffices(
        officesRes.data.map((row: Record<string, unknown>) => ({
          slug: String(row.slug),
          name: String(row.name),
          email: String(row.email),
          description: String(row.description),
        }))
      )
    }

    if (!topicsRes.error && Array.isArray(topicsRes.data) && topicsRes.data.length > 0) {
      setTopics(
        topicsRes.data.map((row: Record<string, unknown>) => ({
          key: String(row.key),
          officeSlug: String(row.office_slug),
          category: String(row.category),
          label: String(row.label),
        }))
      )
    }

    if (!issuesRes.error && Array.isArray(issuesRes.data)) {
      setIssues(issuesRes.data.map((row: Record<string, unknown>) => mapIssueRow(row)))
    }

    setUser({
      id: authUser.id,
      email: authUser.email ?? '',
      username: finalUsername,
      emailVerified: Boolean(authUser.emailVerified),
    })
    setMode('live')
    setCheckingSession(false)

    const repAllowed = await loadLiveClassRep()
    await loadLiveGroups(repAllowed)
  }, [loadLiveClassRep, loadLiveGroups])

  useEffect(() => {
    if (isBackendConfigured()) {
      void hydrateLiveSession()
    }
  }, [hydrateLiveSession])

  function enterDemoMode() {
    setOffices(UNIVERSITY_OFFICES)
    setTopics(ISSUE_TOPICS)
    setIssues(loadDemoIssues())
    setRepCounts(DEMO_CLASS_REP_COUNTS)
    setDemoGroups(loadDemoGroups())
    setDemoIdentity(DEMO_MEMBER_IDENTITY)
    setDemoDeadlineLocked(false)
    setIsClassRep(true)
    setRepError(null)
    setRepLoading(false)
    setGroupsLoading(false)
    setUser({
      id: 'demo-user',
      email: DEMO_EMAIL,
      username: DEMO_USERNAME,
      emailVerified: true,
    })
    setMode('demo')
    setActiveTab('issues')
  }

  function resetDemoData() {
    resetClassDemo()
    setActiveTab('issues')
    saveDemoIssues(createInitialDemoIssues())
    saveDemoGroups(createInitialDemoGroupActivities())
    setDemoIdentity(DEMO_MEMBER_IDENTITY)
    setDemoDeadlineLocked(false)
    showToast('Sample demo data reset.')
  }

  async function handleSignOut() {
    if (mode === 'live' && isBackendConfigured()) {
      await getBackend().auth.signOut()
    }
    setMode(null)
    setUser(null)
    setIssues([])
    setRepCounts([])
    setIsClassRep(false)
    setLiveStudentActivities([])
    setPublicScreen('about')
    setActiveTab('issues')
    setDraftModal(null)
    setShowReportModal(false)
  }

  // Derive student-safe group activities in demo mode (NEVER exposes other admission numbers).
  const demoStudentActivities: StudentGroupActivity[] = useMemo(() => {
    if (mode !== 'demo') return []
    const myNorm = normalizeAdmission(demoIdentity.admissionNumber)

    return demoGroups
      .filter((act) => act.roster.some((r) => normalizeAdmission(r.admissionNumber) === myNorm))
      .map((act) => {
        const myRow = act.roster.find((r) => normalizeAdmission(r.admissionNumber) === myNorm)
        const locked = demoDeadlineLocked || Date.now() >= new Date(act.deadline).getTime()
        const teammates =
          myRow?.groupId !== null && myRow?.groupId !== undefined
            ? act.roster
                .filter((r) => r.groupId === myRow.groupId)
                .map((r) => ({
                  fullName: r.fullName,
                  isYou: normalizeAdmission(r.admissionNumber) === myNorm,
                }))
            : []

        return {
          id: act.id,
          title: act.title,
          joinCode: act.joinCode,
          groupCount: act.groupCount,
          maxGroupSize: act.maxGroupSize,
          deadline: act.deadline,
          isLocked: locked,
          myGroupId: myRow?.groupId ?? null,
          myFullName: myRow?.fullName ?? demoIdentity.fullName,
          groups: act.groups.map((g) => ({
            id: g.id,
            groupNumber: g.groupNumber,
            name: g.name,
            memberCount: act.roster.filter((r) => r.groupId === g.id).length,
          })),
          teammates,
        }
      })
  }, [demoDeadlineLocked, demoGroups, demoIdentity, mode])

  const effectiveRepGroups: RepGroupActivity[] = useMemo(() => {
    if (mode !== 'demo') return demoGroups
    return demoGroups.map((act) => ({
      ...act,
      isLocked: demoDeadlineLocked || Date.now() >= new Date(act.deadline).getTime(),
    }))
  }, [demoDeadlineLocked, demoGroups, mode])

  // Issue handlers
  async function handleCreateIssue(input: NewIssueInput) {
    setSavingIssue(true)
    const nowIso = new Date().toISOString()

    if (mode === 'demo') {
      const nextId = issues.reduce((max, item) => Math.max(max, item.id), 100) + 1
      const created: IssueRecord = {
        id: nextId,
        officeSlug: input.officeSlug,
        topicKey: input.topicKey,
        title: input.title,
        details: input.details,
        status: 'open',
        createdAt: nowIso,
        sentAt: null,
        repliedAt: null,
        solvedAt: null,
        updatedAt: nowIso,
      }
      saveDemoIssues([created, ...issues])
      setSavingIssue(false)
      setShowReportModal(false)
      setDraftModal({ issue: created, isFollowUp: false })
      showToast('Issue saved. Preview your email draft.')
      return
    }

    const { data, error } = await getBackend()
      .from('issues')
      .insert({
        office_slug: input.officeSlug,
        topic_key: input.topicKey,
        title: input.title,
        details: input.details,
        status: 'open',
      })
      .select('id, office_slug, topic_key, title, details, status, created_at, sent_at, replied_at, solved_at, updated_at')
      .single()

    setSavingIssue(false)
    if (error || !data) {
      showToast(friendlyDataError(error), true)
      return
    }

    const created = mapIssueRow(data as Record<string, unknown>)
    setIssues((prev) => [created, ...prev])
    setShowReportModal(false)
    setDraftModal({ issue: created, isFollowUp: false })
    showToast('Issue saved. Preview your email draft.')
  }

  async function handleUpdateStatus(issue: IssueRecord, nextStatus: IssueStatus) {
    const nowIso = new Date().toISOString()
    const updatedFields: Partial<IssueRecord> = {
      status: nextStatus,
      updatedAt: nowIso,
      sentAt: nextStatus === 'sent' && !issue.sentAt ? nowIso : issue.sentAt,
      repliedAt: nextStatus === 'replied' ? nowIso : issue.repliedAt,
      solvedAt: nextStatus === 'solved' ? nowIso : null,
    }

    if (mode === 'demo') {
      saveDemoIssues(
        issues.map((item) => (item.id === issue.id ? { ...item, ...updatedFields } : item))
      )
      showToast(`Marked as ${nextStatus}.`)
      return
    }

    setBusyIssueId(issue.id)
    const { data, error } = await getBackend()
      .from('issues')
      .update({
        status: nextStatus,
        updated_at: nowIso,
        sent_at: updatedFields.sentAt,
        replied_at: updatedFields.repliedAt,
        solved_at: updatedFields.solvedAt,
      })
      .eq('id', issue.id)
      .select('id, office_slug, topic_key, title, details, status, created_at, sent_at, replied_at, solved_at, updated_at')
      .single()
    setBusyIssueId(null)

    if (error || !data) {
      showToast(friendlyDataError(error), true)
      return
    }
    const updated = mapIssueRow(data as Record<string, unknown>)
    setIssues((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    showToast(`Marked as ${nextStatus}.`)
  }

  async function handleDeleteIssue(issueId: number) {
    if (mode === 'demo') {
      saveDemoIssues(issues.filter((item) => item.id !== issueId))
      showToast('Issue removed.')
      return
    }

    setBusyIssueId(issueId)
    const { error } = await getBackend().from('issues').delete().eq('id', issueId)
    setBusyIssueId(null)
    if (error) {
      showToast(friendlyDataError(error), true)
      return
    }
    setIssues((prev) => prev.filter((item) => item.id !== issueId))
    showToast('Issue deleted.')
  }

  // Group handlers (Member + Rep)
  async function handleJoinActivity(
    joinCode: string,
    fullName: string,
    admissionNumber: string
  ): Promise<string | null> {
    if (mode === 'demo') {
      const code = joinCode.trim().toUpperCase()
      const target = demoGroups.find((a) => a.joinCode === code)
      if (!target) return 'No activity matches that join code.'

      const norm = normalizeAdmission(admissionNumber)
      setDemoIdentity({ fullName: fullName.trim(), admissionNumber: admissionNumber.trim() })

      const exists = target.roster.some((r) => normalizeAdmission(r.admissionNumber) === norm)
      if (!exists) {
        const nextRosterId =
          demoGroups.flatMap((a) => a.roster).reduce((max, r) => Math.max(max, r.id), 100) + 1
        saveDemoGroups(
          demoGroups.map((a) =>
            a.id === target.id
              ? {
                  ...a,
                  roster: [
                    ...a.roster,
                    {
                      id: nextRosterId,
                      fullName: fullName.trim(),
                      admissionNumber: admissionNumber.trim(),
                      groupId: null,
                      source: 'self',
                      hasAccount: true,
                    },
                  ],
                }
              : a
          )
        )
      }
      showToast(`Joined ${target.title}.`)
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('join_group_activity', {
      p_join_code: joinCode,
      p_full_name: fullName,
      p_admission_number: admissionNumber,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Joined class activity.')
    return null
  }

  async function handlePickGroup(activityId: number, groupId: number): Promise<string | null> {
    if (mode === 'demo') {
      const target = demoGroups.find((a) => a.id === activityId)
      if (!target) return 'Activity not found.'
      if (demoDeadlineLocked) return 'Choices are locked because the deadline has passed.'
      const norm = normalizeAdmission(demoIdentity.admissionNumber)
      const count = target.roster.filter((r) => r.groupId === groupId).length
      if (count >= target.maxGroupSize) return 'That group is full.'

      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                roster: a.roster.map((r) =>
                  normalizeAdmission(r.admissionNumber) === norm ? { ...r, groupId } : r
                ),
              }
            : a
        )
      )
      showToast('Group updated.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('pick_group', {
      p_activity_id: activityId,
      p_group_id: groupId,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Group updated.')
    return null
  }

  async function handleSubmitPreformed(
    activityId: number,
    members: { fullName: string; admissionNumber: string }[]
  ): Promise<string | null> {
    if (mode === 'demo') {
      const target = demoGroups.find((a) => a.id === activityId)
      if (!target) return 'Activity not found.'
      if (demoDeadlineLocked) return 'Choices are locked because the deadline has passed.'
      const emptyGroup = target.groups.find(
        (g) => !target.roster.some((r) => r.groupId === g.id)
      )
      if (!emptyGroup) return 'There are no empty groups left.'

      const myNorm = normalizeAdmission(demoIdentity.admissionNumber)
      const norms = members.map((m) => normalizeAdmission(m.admissionNumber))
      if (!norms.includes(myNorm)) {
        return `Include your own admission number (${demoIdentity.admissionNumber}).`
      }

      for (const m of members) {
        const n = normalizeAdmission(m.admissionNumber)
        const existing = target.roster.find((r) => normalizeAdmission(r.admissionNumber) === n)
        if (existing && existing.groupId !== null && n !== myNorm) {
          return `${existing.fullName} is already placed in another group.`
        }
      }

      let nextId = demoGroups.flatMap((a) => a.roster).reduce((max, r) => Math.max(max, r.id), 100) + 1
      const nextRoster = [...target.roster]
      for (const m of members) {
        const n = normalizeAdmission(m.admissionNumber)
        const idx = nextRoster.findIndex((r) => normalizeAdmission(r.admissionNumber) === n)
        if (idx >= 0) {
          nextRoster[idx] = { ...nextRoster[idx], groupId: emptyGroup.id }
        } else {
          nextRoster.push({
            id: nextId,
            fullName: m.fullName.trim(),
            admissionNumber: m.admissionNumber.trim(),
            groupId: emptyGroup.id,
            source: 'preformed',
            hasAccount: false,
          })
          nextId += 1
        }
      }

      saveDemoGroups(
        demoGroups.map((a) => (a.id === activityId ? { ...a, roster: nextRoster } : a))
      )
      showToast(`Group placed in ${emptyGroup.name}.`)
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('submit_preformed_group', {
      p_activity_id: activityId,
      p_members: members,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Your group has been saved.')
    return null
  }

  async function handleCreateActivity(input: ActivityFormInput): Promise<string | null> {
    if (mode === 'demo') {
      const nextId = demoGroups.reduce((max, a) => Math.max(max, a.id), 200) + 1
      const nextGroupId =
        demoGroups.flatMap((a) => a.groups).reduce((max, g) => Math.max(max, g.id), 10) + 1
      const created: RepGroupActivity = {
        id: nextId,
        title: input.title,
        joinCode: generateDemoJoinCode(),
        groupCount: input.groupCount,
        maxGroupSize: input.maxGroupSize,
        deadline: input.deadline,
        isLocked: Date.now() >= new Date(input.deadline).getTime(),
        placementsConfirmedAt: null,
        groups: Array.from({ length: input.groupCount }, (_, i) => ({
          id: nextGroupId + i,
          groupNumber: i + 1,
          name: `Group ${i + 1}`,
        })),
        roster: [],
      }
      saveDemoGroups([created, ...demoGroups])
      showToast(`Created ${input.title}.`)
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_create_activity', {
      p_title: input.title,
      p_group_count: input.groupCount,
      p_max_group_size: input.maxGroupSize,
      p_deadline: input.deadline,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast(`Created ${input.title}.`)
    return null
  }

  async function handleUpdateActivity(
    activityId: number,
    input: ActivityFormInput
  ): Promise<string | null> {
    if (mode === 'demo') {
      const current = demoGroups.find((a) => a.id === activityId)
      if (!current) return 'Activity not found.'
      const nextGroups = [...current.groups]
      if (input.groupCount > current.groups.length) {
        const baseId =
          demoGroups.flatMap((a) => a.groups).reduce((max, g) => Math.max(max, g.id), 10) + 1
        for (let i = current.groups.length + 1; i <= input.groupCount; i += 1) {
          nextGroups.push({ id: baseId + i, groupNumber: i, name: `Group ${i}` })
        }
      } else if (input.groupCount < current.groups.length) {
        const blocked = nextGroups
          .filter((g) => g.groupNumber > input.groupCount)
          .some((g) => current.roster.some((r) => r.groupId === g.id))
        if (blocked) return 'Move students out of higher groups before reducing the count.'
        nextGroups.splice(input.groupCount)
      }

      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                title: input.title,
                groupCount: input.groupCount,
                maxGroupSize: input.maxGroupSize,
                deadline: input.deadline,
                groups: nextGroups,
              }
            : a
        )
      )
      showToast('Activity updated.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_update_activity', {
      p_activity_id: activityId,
      p_title: input.title,
      p_group_count: input.groupCount,
      p_max_group_size: input.maxGroupSize,
      p_deadline: input.deadline,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Activity updated.')
    return null
  }

  async function handleImportRoster(
    activityId: number,
    entries: { fullName: string; admissionNumber: string }[]
  ): Promise<string | null> {
    if (mode === 'demo') {
      const target = demoGroups.find((a) => a.id === activityId)
      if (!target) return 'Activity not found.'
      let nextId = demoGroups.flatMap((a) => a.roster).reduce((max, r) => Math.max(max, r.id), 100) + 1
      const existingNorms = new Set(target.roster.map((r) => normalizeAdmission(r.admissionNumber)))
      const additions: RosterEntry[] = []
      let skipped = 0
      for (const entry of entries) {
        const norm = normalizeAdmission(entry.admissionNumber)
        if (existingNorms.has(norm)) {
          skipped += 1
          continue
        }
        existingNorms.add(norm)
        additions.push({
          id: nextId,
          fullName: entry.fullName,
          admissionNumber: entry.admissionNumber,
          groupId: null,
          source: 'rep' as const,
          hasAccount: false,
        })
        nextId += 1
      }
      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId ? { ...a, roster: [...a.roster, ...additions] } : a
        )
      )
      showToast(`Added ${additions.length} students${skipped > 0 ? `, skipped ${skipped} duplicates` : ''}.`)
      return null
    }

    setGroupsBusy(true)
    const { data, error } = await getBackend().rpc('rep_import_roster', {
      p_activity_id: activityId,
      p_entries: entries,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    const res = (data ?? {}) as { added?: number; skipped?: number }
    showToast(`Added ${res.added ?? 0} students${res.skipped ? `, skipped ${res.skipped}` : ''}.`)
    return null
  }

  async function handleUpdateRosterEntry(
    activityId: number,
    rosterId: number,
    fullName: string,
    admissionNumber: string
  ): Promise<string | null> {
    if (mode === 'demo') {
      const target = demoGroups.find((a) => a.id === activityId)
      if (!target) return 'Activity not found.'
      const norm = normalizeAdmission(admissionNumber)
      const duplicate = target.roster.some(
        (r) => r.id !== rosterId && normalizeAdmission(r.admissionNumber) === norm
      )
      if (duplicate) return 'Another student already uses that admission number.'

      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                roster: a.roster.map((r) =>
                  r.id === rosterId
                    ? { ...r, fullName: fullName.trim(), admissionNumber: admissionNumber.trim() }
                    : r
                ),
              }
            : a
        )
      )
      showToast('Student details updated.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_update_roster_entry', {
      p_roster_id: rosterId,
      p_full_name: fullName,
      p_admission_number: admissionNumber,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Student details updated.')
    return null
  }

  async function handleMoveStudent(
    activityId: number,
    rosterId: number,
    groupId: number | null
  ): Promise<string | null> {
    if (mode === 'demo') {
      const target = demoGroups.find((a) => a.id === activityId)
      if (!target) return 'Activity not found.'
      if (groupId !== null) {
        const count = target.roster.filter((r) => r.groupId === groupId && r.id !== rosterId).length
        if (count >= target.maxGroupSize) return 'That group is already full.'
      }
      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                roster: a.roster.map((r) => (r.id === rosterId ? { ...r, groupId } : r)),
              }
            : a
        )
      )
      showToast('Group updated.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_move_student', {
      p_roster_id: rosterId,
      p_group_id: groupId,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Group updated.')
    return null
  }

  async function handleRenameGroup(
    activityId: number,
    groupId: number,
    name: string
  ): Promise<string | null> {
    const clean = name.trim()
    if (!clean) return 'Enter a group name.'
    if (mode === 'demo') {
      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                groups: a.groups.map((g) => (g.id === groupId ? { ...g, name: clean } : g)),
              }
            : a
        )
      )
      showToast('Group renamed.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_rename_group', {
      p_group_id: groupId,
      p_name: clean,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Group renamed.')
    return null
  }

  async function handleRemoveRosterEntry(activityId: number, rosterId: number): Promise<string | null> {
    if (mode === 'demo') {
      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? { ...a, roster: a.roster.filter((r) => r.id !== rosterId) }
            : a
        )
      )
      showToast('Student removed.')
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_remove_roster_entry', {
      p_roster_id: rosterId,
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast('Student removed.')
    return null
  }

  async function handleConfirmPlacements(
    activityId: number,
    placements: ProposedPlacement[]
  ): Promise<string | null> {
    if (mode === 'demo') {
      const map = new Map(placements.map((p) => [p.rosterId, p.groupId]))
      saveDemoGroups(
        demoGroups.map((a) =>
          a.id === activityId
            ? {
                ...a,
                placementsConfirmedAt: new Date().toISOString(),
                roster: a.roster.map((r) =>
                  map.has(r.id) ? { ...r, groupId: map.get(r.id) ?? null } : r
                ),
              }
            : a
        )
      )
      showToast(`Placed ${placements.length} students.`)
      return null
    }

    setGroupsBusy(true)
    const { error } = await getBackend().rpc('rep_confirm_placements', {
      p_activity_id: activityId,
      p_placements: placements.map((p) => ({ rosterId: p.rosterId, groupId: p.groupId })),
    })
    setGroupsBusy(false)
    if (error) return friendlyDataError(error)
    await loadLiveGroups(isClassRep)
    showToast(`Placed ${placements.length} students.`)
    return null
  }

  if (checkingSession) {
    return <div className="loading-screen">Checking sign-in...</div>
  }

  if (!mode || !user) {
    if (publicScreen === 'about') {
      return (
        <AboutView
          onSignUp={() => setPublicScreen('sign-up')}
          onSignIn={() => setPublicScreen('sign-in')}
          onTryDemo={enterDemoMode}
        />
      )
    }
    return (
      <AuthView
        initialScreen={publicScreen}
        onBackToAbout={() => setPublicScreen('about')}
        onEnterDemo={enterDemoMode}
        onAuthenticated={(pendingUsername) => {
          if (pendingUsername) {
            window.sessionStorage.setItem(PENDING_USERNAME_KEY, pendingUsername)
          }
          setCheckingSession(true)
          void hydrateLiveSession(pendingUsername)
        }}
      />
    )
  }

  const officeBySlug = new Map(offices.map((o) => [o.slug, o]))
  const topicByKey = new Map(topics.map((t) => [t.key, t]))

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => setActiveTab('issues')}>
            <span className="brand-mark" aria-hidden="true">N</span>
            <span className="brand-name">Nudge</span>
          </button>

          <nav className="desktop-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-btn ${activeTab === 'issues' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('issues')}
            >
              <IconList size={18} />
              My issues
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'groups' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('groups')}
            >
              <IconGrid size={18} />
              Groups
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'class' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('class')}
            >
              <IconUsers size={18} />
              Class
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'class-rep' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('class-rep')}
            >
              <IconUsers size={18} />
              Class rep
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'account' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('account')}
            >
              <IconUser size={18} />
              {user.username}
            </button>
          </nav>
        </div>
      </header>

      {mode === 'demo' && (
        <div className="demo-banner" role="region" aria-label="Demo notice">
          <div className="demo-banner-inner">
            <span>Demo mode: fake sample data only. Nothing is sent by email.</span>
            <div className="demo-banner-actions">
              <button type="button" className="btn-link" onClick={resetDemoData}>
                Reset demo
              </button>
              <button type="button" className="btn-link" onClick={() => void handleSignOut()}>
                Exit demo
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="main-content">
        {activeTab === 'issues' && (
          <IssuesView
            issues={issues}
            offices={offices}
            topics={topics}
            busyIssueId={busyIssueId}
            onOpenReport={() => setShowReportModal(true)}
            onOpenDraft={(issue, isFollowUp) => setDraftModal({ issue, isFollowUp })}
            onUpdateStatus={(issue, nextStatus) => {
              void handleUpdateStatus(issue, nextStatus)
            }}
            onDeleteIssue={(id) => {
              void handleDeleteIssue(id)
            }}
          />
        )}

        {activeTab === 'groups' && (
          <GroupsView
            isDemo={mode === 'demo'}
            isClassRep={isClassRep}
            loading={groupsLoading}
            busy={groupsBusy}
            studentActivities={mode === 'demo' ? demoStudentActivities : liveStudentActivities}
            repActivities={effectiveRepGroups}
            savedIdentity={mode === 'demo' ? demoIdentity : savedIdentity}
            demoDeadlineLocked={demoDeadlineLocked}
            onToggleDemoDeadline={() => setDemoDeadlineLocked((prev) => !prev)}
            onJoinActivity={handleJoinActivity}
            onPickGroup={handlePickGroup}
            onSubmitPreformedGroup={handleSubmitPreformed}
            onCreateActivity={handleCreateActivity}
            onUpdateActivity={handleUpdateActivity}
            onImportRoster={handleImportRoster}
            onUpdateRosterEntry={handleUpdateRosterEntry}
            onMoveStudent={handleMoveStudent}
            onRenameGroup={handleRenameGroup}
            onRemoveRosterEntry={handleRemoveRosterEntry}
            onConfirmPlacements={handleConfirmPlacements}
          />
        )}

        {activeTab === 'class' && mode && (
          <ClassView mode={mode} isRep={isClassRep} issues={issues} />
        )}

        {activeTab === 'class-rep' && (
          <ClassRepView
            isAuthorized={isClassRep}
            loading={repLoading}
            error={repError}
            counts={repCounts}
            onRefresh={() => {
              void loadLiveClassRep()
            }}
            onReportOwnIssue={() => setShowReportModal(true)}
          />
        )}

        {activeTab === 'class-rep' && isClassRep && mode && (
          <OfficeEmails
            mode={mode}
            offices={offices}
            onSaved={(saved) => setOffices((list) => list.map((o) => (o.slug === saved.slug ? saved : o)))}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            offices={offices}
            isDemo={mode === 'demo'}
            user={user}
            isClassRep={isClassRep}
            onResetDemo={resetDemoData}
            onSignOut={() => {
              void handleSignOut()
            }}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'issues' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('issues')}
        >
          <IconList size={20} />
          Issues
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'groups' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('groups')}
        >
          <IconGrid size={20} />
          Groups
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'class' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('class')}
        >
          <IconUsers size={20} />
          Class
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'class-rep' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('class-rep')}
        >
          <IconUsers size={20} />
          Rep
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === 'account' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('account')}
        >
          <IconUser size={20} />
          Account
        </button>
      </nav>

      {showReportModal && (
        <ReportIssueModal
          offices={offices}
          topics={topics}
          submitting={savingIssue}
          onClose={() => setShowReportModal(false)}
          onSubmit={handleCreateIssue}
        />
      )}

      {draftModal && (
        <DraftPreviewModal
          issue={draftModal.issue}
          office={officeBySlug.get(draftModal.issue.officeSlug)}
          topic={topicByKey.get(draftModal.issue.topicKey)}
          username={user.username}
          isFollowUp={draftModal.isFollowUp}
          onClose={() => setDraftModal(null)}
          onMarkAsSent={(issue) => {
            void handleUpdateStatus(issue, 'sent')
          }}
        />
      )}

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast ${toast.isWarning ? 'is-warning' : ''}`}>{toast.message}</div>
        </div>
      )}
    </div>
  )
}
