import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { friendlyDataError, getBackend } from '../lib/backend'
import { ActivitiesView } from './ActivitiesView'
import { CollectView } from './CollectView'
import { SharedIssues } from './SharedIssues'
import type { AppMode, IssueRecord, Office } from '../types'

interface Member { id: string | null; username: string; isRep: boolean; isYou: boolean }
interface Post {
  id: number; officeName: string; topicLabel: string; problem: string
  solution: string; sharedBy: string | null; canRemove: boolean
}

const DEMO_MEMBERS: Member[] = [
  { id: 'demo-user', username: 'demo_student', isRep: true, isYou: true },
  { id: 'm2', username: 'amani_k', isRep: false, isYou: false },
  { id: 'm3', username: 'brian_o', isRep: false, isYou: false },
]
const DEMO_POSTS: Post[] = [
  {
    id: 1, officeName: 'IT and Portal Support', topicLabel: 'Missing units or login issue on LMS',
    problem: 'Two units did not show on the learning portal',
    solution: 'I emailed IT support with my registration slip attached. The units appeared after they synced my record.',
    sharedBy: null, canRemove: false,
  },
]

export function ClassView({ mode, isRep, issues, offices }: { mode: AppMode; isRep: boolean; issues: IssueRecord[]; offices: Office[] }) {
  const demo = mode === 'demo'
  const [view, setView] = useState<'solved' | 'collect' | 'activities' | 'issues' | 'members'>('collect')
  const [members, setMembers] = useState<Member[]>(demo ? DEMO_MEMBERS : [])
  const [posts, setPosts] = useState<Post[]>(demo ? DEMO_POSTS : [])
  const [issueId, setIssueId] = useState('')
  const [problem, setProblem] = useState('')
  const [solution, setSolution] = useState('')
  const [showName, setShowName] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const solved = issues.filter((item) => item.status === 'solved')

  const load = useCallback(async () => {
    if (demo) return
    const backend = getBackend()
    const [m, p] = await Promise.all([backend.rpc('get_class_members'), backend.rpc('get_shared_solutions')])
    if (m.error || p.error) {
      setError(friendlyDataError(m.error ?? p.error))
      return
    }
    setMembers((m.data as Record<string, unknown>[]).map((r) => ({
      id: r.member_id ? String(r.member_id) : null,
      username: String(r.username), isRep: Boolean(r.is_rep), isYou: Boolean(r.is_you),
    })))
    setPosts((p.data as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id), officeName: String(r.office_name), topicLabel: String(r.topic_label),
      problem: String(r.problem), solution: String(r.solution),
      sharedBy: r.shared_by ? String(r.shared_by) : null, canRemove: Boolean(r.can_remove),
    })))
  }, [demo])

  useEffect(() => { void load() }, [load])

  async function share(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const issue = solved.find((item) => item.id === Number(issueId))
    if (!issue) return setError('Choose one of your solved issues.')
    if (problem.trim().length < 3 || solution.trim().length < 10) {
      return setError('Describe the problem and how it was solved in a full sentence.')
    }
    if (demo) {
      setPosts((list) => [{
        id: Date.now(), officeName: 'Your office', topicLabel: 'Shared in demo', problem, solution,
        sharedBy: showName ? 'demo_student' : null, canRemove: true,
      }, ...list])
    } else {
      setBusy(true)
      const { error: rpcError } = await getBackend().rpc('share_solution', {
        p_issue_id: issue.id, p_problem: problem, p_solution: solution, p_show_name: showName,
      })
      setBusy(false)
      if (rpcError) return setError(friendlyDataError(rpcError))
      await load()
    }
    setIssueId(''); setProblem(''); setSolution(''); setShowName(false)
  }

  async function removePost(id: number) {
    setError(null)
    if (demo) return setPosts((list) => list.filter((post) => post.id !== id))
    const { error: rpcError } = await getBackend().rpc('remove_shared_solution', { p_id: id })
    if (rpcError) return setError(friendlyDataError(rpcError))
    await load()
  }

  async function setRep(member: Member, makeRep: boolean) {
    setError(null)
    if (demo) {
      return setMembers((list) => list.map((m) => (m.id === member.id ? { ...m, isRep: makeRep } : m)))
    }
    const { error: rpcError } = await getBackend().rpc('rep_set_admin', {
      p_member_id: member.id, p_make_rep: makeRep,
    })
    if (rpcError) return setError(friendlyDataError(rpcError))
    await load()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Class</h1>
          <p className="page-subtitle">Forms, group work, solved issues and your class reps.</p>
        </div>
        <div className="segmented">
          <button type="button" className={`segmented-btn ${view === 'collect' ? 'is-active' : ''}`} onClick={() => setView('collect')}>Forms</button>
          <button type="button" className={`segmented-btn ${view === 'activities' ? 'is-active' : ''}`} onClick={() => setView('activities')}>Activities</button>
          <button type="button" className={`segmented-btn ${view === 'issues' ? 'is-active' : ''}`} onClick={() => setView('issues')}>Shared issues</button>
          <button type="button" className={`segmented-btn ${view === 'solved' ? 'is-active' : ''}`} onClick={() => setView('solved')}>Solved issues</button>
          <button type="button" className={`segmented-btn ${view === 'members' ? 'is-active' : ''}`} onClick={() => setView('members')}>Members</button>
        </div>
      </div>

      {error && <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      {(view === 'solved' || view === 'issues') && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h2 className="section-title">Office emails</h2>
          {offices.map((office) => {
            const isSet = office.email.includes('@') && !office.email.startsWith('REPLACE_')
            return (
              <div className="roster-row" key={office.slug}>
                <div className="roster-row-main">
                  <span className="roster-row-name">{office.name}</span>
                  {isSet
                    ? <a href={`mailto:${office.email}`} style={{ overflowWrap: 'anywhere' }}>{office.email}</a>
                    : <span>Not added yet</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {view === 'collect' ? (
        <CollectView demo={demo} isRep={isRep} />
      ) : view === 'activities' ? (
        <ActivitiesView demo={demo} isRep={isRep} />
      ) : view === 'issues' ? (
        <SharedIssues demo={demo} isRep={isRep} issues={issues} />
      ) : view === 'members' ? (
        <div className="card">
          {members.map((member) => (
            <div className="roster-row" key={member.username}>
              <div className="roster-row-main">
                <span className="roster-row-name">{member.username}{member.isYou ? ' (you)' : ''}</span>
                <span className="action-row">
                  {member.isRep && <span className="tag tag-lime">Class rep</span>}
                  {isRep && !member.isYou && (
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => void setRep(member, !member.isRep)}>
                      {member.isRep ? 'Remove as rep' : 'Make class rep'}
                    </button>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {solved.length > 0 && (
            <form className="card form-stack" onSubmit={share} style={{ marginBottom: 24 }}>
              <h2 className="section-title">Share how you solved one</h2>
              <div className="field">
                <label htmlFor="share-issue">Your solved issue</label>
                <select id="share-issue" className="select" value={issueId} onChange={(e) => {
                  setIssueId(e.target.value)
                  setProblem(solved.find((item) => item.id === Number(e.target.value))?.title ?? '')
                }}>
                  <option value="">Choose an issue</option>
                  {solved.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="share-problem">The problem, without private details</label>
                <input id="share-problem" className="input" maxLength={160} value={problem} onChange={(e) => setProblem(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="share-solution">How it was solved</label>
                <textarea id="share-solution" className="textarea" maxLength={1000} value={solution} onChange={(e) => setSolution(e.target.value)} />
              </div>
              <label className="confirm-row">
                <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
                Show my name
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>Share with class</button>
            </form>
          )}
          {posts.length === 0 ? (
            <div className="empty-state"><h2>No solutions yet</h2><p>When someone shares how an issue was solved, it appears here.</p></div>
          ) : (
            <div className="issue-grid">
              {posts.map((post) => (
                <article className="issue-card" key={post.id}>
                  <p className="issue-meta">{post.officeName} / {post.topicLabel}</p>
                  <h3 className="issue-title">{post.problem}</h3>
                  <p style={{ margin: 0 }}>{post.solution}</p>
                  <div className="issue-footer">
                    <span>Shared by {post.sharedBy ?? 'a classmate'}</span>
                    {post.canRemove && <button type="button" className="btn-link" onClick={() => void removePost(post.id)}>Remove</button>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
