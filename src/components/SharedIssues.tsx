import { useCallback, useEffect, useState } from 'react'
import { friendlyDataError, getBackend } from '../lib/backend'
import { demoData } from '../lib/classData'
import type { IssueRecord } from '../types'

interface Shared { id: number; who: string; office: string; title: string; status: string }

/** Students choose which of their issues the rep can see. Reps see the chosen ones. */
export function SharedIssues({ demo, isRep, issues }: { demo: boolean; isRep: boolean; issues: IssueRecord[] }) {
  const [sharedIds, setSharedIds] = useState<number[]>(demo ? demoData.sharedIssueIds : [])
  const [forRep, setForRep] = useState<Shared[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (demo) return setSharedIds([...demoData.sharedIssueIds])
    const backend = getBackend()
    const mine = await backend.rpc('get_my_shared_issue_ids')
    if (mine.error) return setError(friendlyDataError(mine.error))
    setSharedIds(((mine.data ?? []) as unknown[]).map(Number))
    if (!isRep) return
    const all = await backend.rpc('rep_get_shared_issues')
    if (all.error) return setError(friendlyDataError(all.error))
    setForRep(((all.data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id), who: String(r.username), office: String(r.office_name),
      title: String(r.title), status: String(r.status),
    })))
  }, [demo, isRep])

  useEffect(() => { void load() }, [load])

  async function toggle(id: number, shared: boolean) {
    setError(null)
    if (demo) {
      demoData.sharedIssueIds = shared ? [...demoData.sharedIssueIds, id] : demoData.sharedIssueIds.filter((x) => x !== id)
    } else {
      const { error: rpcError } = await getBackend().rpc('set_issue_shared', { p_issue_id: id, p_shared: shared })
      if (rpcError) return setError(friendlyDataError(rpcError))
    }
    await load()
  }

  const rows: Shared[] = demo
    ? issues.filter((i) => sharedIds.includes(i.id)).map((i) => ({
        id: i.id, who: 'demo_student', office: i.officeSlug.replace(/-/g, ' '), title: i.title, status: i.status,
      }))
    : forRep

  return (
    <div>
      {error && <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      <div className="card form-stack" style={{ marginBottom: 24 }}>
        <h2 className="section-title">Share with class rep</h2>
        <p>Your issues stay private unless you tick them.</p>
        {issues.length === 0 && <p>You have no issues yet.</p>}
        {issues.map((i) => (
          <label className="confirm-row" key={i.id}>
            <input type="checkbox" checked={sharedIds.includes(i.id)} onChange={(e) => void toggle(i.id, e.target.checked)} />
            <span>{i.title} ({i.status})</span>
          </label>
        ))}
      </div>
      {isRep && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h2 className="section-title">Issues students shared with you</h2>
          {rows.length === 0 && <p>Nothing shared yet.</p>}
          {rows.map((r) => (
            <div className="roster-row" key={r.id}>
              <div className="roster-row-main">
                <span className="roster-row-name">{r.who}: {r.title}</span>
                <span>{r.office}, {r.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
