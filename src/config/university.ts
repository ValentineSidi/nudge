import type { IssueTopic, Office } from '../types'

// ---------------------------------------------------------------------------
// Single easy-to-edit university configuration file.
// Update the placeholder domain and office emails here when you have
// official university details. Also add a new SQL migration to update
// public.app_settings and public.offices in the deployed database.
// ---------------------------------------------------------------------------

/**
 * Only emails ending in this domain can sign up and save reports.
 * Example when ready: 'ouk.ac.ke' (without the @ symbol).
 */
export const ALLOWED_EMAIL_DOMAIN = 'YOUR_DOMAIN'

/**
 * Friendly name shown in email draft templates and helper notes.
 */
export const UNIVERSITY_LABEL = 'University'

/**
 * Number of days waiting before an open or sent issue shows a follow-up warning.
 */
export const NUDGE_AFTER_DAYS = 5

/**
 * Placeholder office emails. Replace each REPLACE_WITH_* value with the
 * official address before sending real emails to university offices.
 */
export const UNIVERSITY_OFFICES: Office[] = [
  {
    slug: 'registrar',
    name: 'Registrar and Records',
    email: 'REPLACE_WITH_REGISTRAR_EMAIL',
    description: 'Registration, transcripts, student status letters, and graduation records.',
  },
  {
    slug: 'examinations',
    name: 'Examinations Office',
    email: 'REPLACE_WITH_EXAMS_EMAIL',
    description: 'Missing marks, exam timetables, retakes, and result inquiries.',
  },
  {
    slug: 'finance',
    name: 'Student Finance',
    email: 'REPLACE_WITH_FINANCE_EMAIL',
    description: 'Tuition statements, fee clearance, receipts, and funding inquiries.',
  },
  {
    slug: 'it-support',
    name: 'IT and Portal Support',
    email: 'REPLACE_WITH_IT_EMAIL',
    description: 'LMS access, student portal logins, email accounts, and technical issues.',
  },
  {
    slug: 'library',
    name: 'Library Services',
    email: 'REPLACE_WITH_LIBRARY_EMAIL',
    description: 'Digital library access, reading lists, and borrowing questions.',
  },
  {
    slug: 'student-affairs',
    name: 'Student Affairs',
    email: 'REPLACE_WITH_STUDENT_AFFAIRS_EMAIL',
    description: 'Welfare, accommodation advice, accessibility, and general student support.',
  },
]

export const ISSUE_TOPICS: IssueTopic[] = [
  { key: 'missing-marks', officeSlug: 'examinations', category: 'Marks', label: 'Missing exam or CAT marks' },
  { key: 'exam-timetable', officeSlug: 'examinations', category: 'Timetable', label: 'Exam timetable clash or missing unit' },
  { key: 'retake-appeal', officeSlug: 'examinations', category: 'Results', label: 'Remarking or retake update delayed' },
  { key: 'course-registration', officeSlug: 'registrar', category: 'Registration', label: 'Unit registration blocked or pending' },
  { key: 'transcript-request', officeSlug: 'registrar', category: 'Documents', label: 'Transcript or status letter delayed' },
  { key: 'graduation-list', officeSlug: 'registrar', category: 'Graduation', label: 'Graduation clearance or name correction' },
  { key: 'fee-statement', officeSlug: 'finance', category: 'Fees', label: 'Payment not reflected on fee statement' },
  { key: 'fee-clearance', officeSlug: 'finance', category: 'Clearance', label: 'Fee clearance or refund pending' },
  { key: 'funding-inquiry', officeSlug: 'finance', category: 'Funding', label: 'Scholarship or loan update delayed' },
  { key: 'lms-access', officeSlug: 'it-support', category: 'Portal', label: 'Missing units or login issue on LMS' },
  { key: 'student-email', officeSlug: 'it-support', category: 'Account', label: 'University email account issue' },
  { key: 'portal-error', officeSlug: 'it-support', category: 'Portal', label: 'Student portal error or outage' },
  { key: 'library-access', officeSlug: 'library', category: 'Access', label: 'E-library or journal login issue' },
  { key: 'library-material', officeSlug: 'library', category: 'Resources', label: 'Missing course reading material' },
  { key: 'welfare-support', officeSlug: 'student-affairs', category: 'Support', label: 'Student welfare or advising follow-up' },
  { key: 'accessibility-request', officeSlug: 'student-affairs', category: 'Support', label: 'Accessibility or special arrangement request' },
  { key: 'other-issue', officeSlug: 'student-affairs', category: 'Other', label: 'Other unanswered issue' },
]

export function isDomainPlaceholder(domain: string = ALLOWED_EMAIL_DOMAIN): boolean {
  const normalized = domain.trim().toLowerCase()
  return !normalized || normalized === 'your_domain' || normalized.includes('replace_with')
}

export function isOfficeEmailPlaceholder(email: string): boolean {
  const trimmed = email.trim()
  return !trimmed || trimmed.toUpperCase().startsWith('REPLACE_WITH_') || !trimmed.includes('@')
}

export function isAllowedStudentEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed.includes('@')) return false
  if (isDomainPlaceholder()) return false
  const parts = trimmed.split('@')
  if (parts.length !== 2 || !parts[0]) return false
  return parts[1] === ALLOWED_EMAIL_DOMAIN.trim().toLowerCase()
}
