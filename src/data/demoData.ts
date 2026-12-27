import type {
  ClassRepCount,
  IssueRecord,
  MemberIdentity,
  RepGroupActivity,
} from '../types'

function isoDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString()
}

function isoDaysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

export const DEMO_USERNAME = 'demo_student'
export const DEMO_EMAIL = 'demo-student@example.invalid'

export const DEMO_MEMBER_IDENTITY: MemberIdentity = {
  fullName: 'Amina Wanjiku',
  admissionNumber: 'DEMO/014/2026',
}

export function createInitialDemoIssues(): IssueRecord[] {
  return [
    {
      id: 101,
      officeSlug: 'examinations',
      topicKey: 'missing-marks',
      title: 'Missing CAT and final exam mark for Data Structures',
      details:
        'I sat for both the CAT and the final exam last semester, and my attendance was signed. The unit still shows blank on the portal. Please check the marks sheet and update my record.',
      status: 'sent',
      createdAt: isoDaysAgo(10),
      sentAt: isoDaysAgo(9),
      repliedAt: null,
      solvedAt: null,
      updatedAt: isoDaysAgo(9),
    },
    {
      id: 102,
      officeSlug: 'finance',
      topicKey: 'fee-statement',
      title: 'Semester tuition payment not reflected on statement',
      details:
        'I paid the tuition balance six days ago and have the payment reference ready. My fee statement still shows the old balance, which is blocking exam card download.',
      status: 'open',
      createdAt: isoDaysAgo(6),
      sentAt: null,
      repliedAt: null,
      solvedAt: null,
      updatedAt: isoDaysAgo(6),
    },
    {
      id: 103,
      officeSlug: 'it-support',
      topicKey: 'lms-access',
      title: 'Two registered units missing on LMS dashboard',
      details:
        'After confirming my registration on the student portal, two core units still do not appear in the LMS. Classmates in the same cohort can see the notes and quiz links.',
      status: 'sent',
      createdAt: isoDaysAgo(3),
      sentAt: isoDaysAgo(2),
      repliedAt: null,
      solvedAt: null,
      updatedAt: isoDaysAgo(2),
    },
    {
      id: 104,
      officeSlug: 'library',
      topicKey: 'library-access',
      title: 'E-library login loops back to home screen',
      details:
        'My account signs in to the student portal normally, but opening any journal through the digital library sends me back to the login screen.',
      status: 'replied',
      createdAt: isoDaysAgo(5),
      sentAt: isoDaysAgo(4),
      repliedAt: isoDaysAgo(1),
      solvedAt: null,
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 105,
      officeSlug: 'registrar',
      topicKey: 'transcript-request',
      title: 'Interim academic transcript request',
      details:
        'I requested an interim transcript for an internship application. The confirmation message said it would be ready within 5 working days.',
      status: 'solved',
      createdAt: isoDaysAgo(14),
      sentAt: isoDaysAgo(13),
      repliedAt: isoDaysAgo(9),
      solvedAt: isoDaysAgo(7),
      updatedAt: isoDaysAgo(7),
    },
  ]
}

export const DEMO_CLASS_REP_COUNTS: ClassRepCount[] = [
  {
    officeSlug: 'examinations',
    officeName: 'Examinations Office',
    topicKey: 'missing-marks',
    topicLabel: 'Missing exam or CAT marks',
    category: 'Marks',
    studentCount: 9,
    activeCount: 7,
    repliedCount: 1,
    solvedCount: 1,
    avgDaysWaiting: 8,
    maxDaysWaiting: 14,
  },
  {
    officeSlug: 'finance',
    officeName: 'Student Finance',
    topicKey: 'fee-statement',
    topicLabel: 'Payment not reflected on fee statement',
    category: 'Fees',
    studentCount: 6,
    activeCount: 5,
    repliedCount: 1,
    solvedCount: 0,
    avgDaysWaiting: 6,
    maxDaysWaiting: 11,
  },
  {
    officeSlug: 'it-support',
    officeName: 'IT and Portal Support',
    topicKey: 'lms-access',
    topicLabel: 'Missing units or login issue on LMS',
    category: 'Portal',
    studentCount: 5,
    activeCount: 2,
    repliedCount: 2,
    solvedCount: 1,
    avgDaysWaiting: 3,
    maxDaysWaiting: 5,
  },
  {
    officeSlug: 'registrar',
    officeName: 'Registrar and Records',
    topicKey: 'course-registration',
    topicLabel: 'Unit registration blocked or pending',
    category: 'Registration',
    studentCount: 3,
    activeCount: 2,
    repliedCount: 0,
    solvedCount: 1,
    avgDaysWaiting: 5,
    maxDaysWaiting: 7,
  },
]

export function createInitialDemoGroupActivities(): RepGroupActivity[] {
  return [
    {
      id: 201,
      title: 'HCI groups',
      joinCode: 'HCI428',
      groupCount: 4,
      maxGroupSize: 4,
      deadline: isoDaysFromNow(4),
      isLocked: false,
      placementsConfirmedAt: null,
      groups: [
        { id: 1, groupNumber: 1, name: 'Group 1' },
        { id: 2, groupNumber: 2, name: 'Group 2' },
        { id: 3, groupNumber: 3, name: 'Group 3' },
        { id: 4, groupNumber: 4, name: 'Group 4' },
      ],
      roster: [
        { id: 1, fullName: 'Amina Wanjiku', admissionNumber: 'DEMO/014/2026', groupId: 1, source: 'self', hasAccount: true },
        { id: 2, fullName: 'Brian Otieno', admissionNumber: 'DEMO/015/2026', groupId: 1, source: 'self', hasAccount: true },
        { id: 3, fullName: 'Faith Njeri', admissionNumber: 'DEMO/016/2026', groupId: 1, source: 'preformed', hasAccount: false },
        { id: 4, fullName: 'Daniel Mwangi', admissionNumber: 'DEMO/017/2026', groupId: 2, source: 'self', hasAccount: true },
        { id: 5, fullName: 'Grace Chebet', admissionNumber: 'DEMO/018/2026', groupId: 2, source: 'preformed', hasAccount: true },
        { id: 6, fullName: 'Samuel Kamau', admissionNumber: 'DEMO/019/2026', groupId: null, source: 'rep', hasAccount: false },
        { id: 7, fullName: 'Mercy Akinyi', admissionNumber: 'DEMO/020/2026', groupId: null, source: 'rep', hasAccount: false },
        { id: 8, fullName: 'Kelvin Kiprop', admissionNumber: 'DEMO/021/2026', groupId: null, source: 'rep', hasAccount: true },
        { id: 9, fullName: 'Lydia Muthoni', admissionNumber: 'DEMO/022/2026', groupId: null, source: 'rep', hasAccount: false },
        { id: 10, fullName: 'Victor Ochieng', admissionNumber: 'DEMO/023/2026', groupId: null, source: 'rep', hasAccount: false },
      ],
    },
  ]
}
