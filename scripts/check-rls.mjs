import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js'

// Optional RLS verification script for the preview environment only.
// Never run against production.
// Required env vars:
//   AMPLIFY_BACKEND_URL
//   AMPLIFY_BACKEND_PUBLISHABLE_KEY
//   CHECK_LOGIN_PASSWORD
//   CHECK_EMAIL_A (verified email matching allowed_email_domain)
//   CHECK_EMAIL_B (verified email matching allowed_email_domain)

const password = process.env.CHECK_LOGIN_PASSWORD
const emailA = process.env.CHECK_EMAIL_A
const emailB = process.env.CHECK_EMAIL_B

if (!password || !emailA || !emailB) {
  console.error('Set CHECK_LOGIN_PASSWORD, CHECK_EMAIL_A, and CHECK_EMAIL_B before running.')
  process.exit(1)
}

async function signIn(email) {
  const client = createClientFromEnv()
  const { error } = await client.auth.signIn.email({ email, password })
  if (error) {
    throw new Error(`Sign-in failed for ${email}: ${error.code ?? ''} ${error.message}`)
  }
  return client
}

const a = await signIn(emailA)
const b = await signIn(emailB)
const anon = createClientFromEnv()

const inserted = await a
  .from('issues')
  .insert({
    office_slug: 'registrar',
    topic_key: 'transcript-request',
    title: 'RLS verification test issue',
    details: 'Temporary test row that is deleted immediately after verification.',
    status: 'open',
  })
  .select('id')

if (inserted.error) {
  throw new Error(`Insert failed for A: ${inserted.error.code} ${inserted.error.message}`)
}

const rowId = inserted.data?.[0]?.id

try {
  const aRead = await a.from('issues').select('id').eq('id', rowId)
  const bRead = await b.from('issues').select('id').eq('id', rowId)
  const bUpdate = await b.from('issues').update({ status: 'solved' }).eq('id', rowId).select('id')
  const anonRead = await anon.from('issues').select('id')
  const nonRepRpc = await b.rpc('class_rep_issue_counts')
  const nonRepRoster = await b.from('activity_roster').select('id, admission_number')
  const nonRepActivities = await b.rpc('rep_list_activities')

  const checks = {
    ownerCanRead: aRead.data?.length === 1,
    otherUserBlockedFromRead: (bRead.data?.length ?? 0) === 0,
    otherUserBlockedFromUpdate: (bUpdate.data?.length ?? 0) === 0,
    anonBlocked: Boolean(anonRead.error) || (anonRead.data?.length ?? 0) === 0,
    nonRepBlockedFromIssueCounts: Boolean(nonRepRpc.error),
    nonRepBlockedFromAdmissionNumbers:
      Boolean(nonRepRoster.error) || (nonRepRoster.data?.length ?? 0) === 0,
    nonRepBlockedFromRepActivities: Boolean(nonRepActivities.error),
  }

  console.log(checks)
  const ok = Object.values(checks).every(Boolean)
  process.exitCode = ok ? 0 : 1
} finally {
  if (rowId !== undefined) {
    await a.from('issues').delete().eq('id', rowId)
  }
}
