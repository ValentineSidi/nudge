import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { friendlyDataError, getBackend } from '../lib/backend'
import { demoData, downloadCsv, type Activity } from '../lib/classData'

export function ActivitiesView({ demo, isRep }: { demo: boolean; isRep: boolean }) {
  const [list, setList] = useState<Activity[]>(demo ? demoData.activities : [])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (demo) return setList([...demoData.activities])
    const { data, error: rpcError } = await getBackend().rpc('get_activities')
    if (rpcError) return setError(friendlyDataError(rpcError))
    setList((data ?? []) as Activity[])
  }, [demo])

  useEffect(() => { void load() }, [load])

  async function call(name: string, args: Record<string, unknown>, demoChange: () => void) {
    setError(null)
    if (demo) demoChange()
    else {
      const { error: rpcError } = await getBackend().rpc(name, args)
      if (rpcError) { setError(friendlyDataError(rpcError)); return false }
    }
    await load()
    return true
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title')).trim()
    const details = String(data.get('details')).trim()
    if (title.length < 3 || details.length < 3) return setError('Add a title and what the group is doing.')
    const ok = await call('rep_create_activity', { p_title: title, p_details: details }, () => {
      demoData.activities = [{ id: Date.now(), title, details, responses: [] }, ...demoData.activities]
    })
    if (ok) form.reset()
  }

  async function respond(event: FormEvent<HTMLFormElement>, item: Activity) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const fullName = String(data.get('name')).trim()
    const admissionNumber = String(data.get('admission')).trim()
    const note = String(data.get('note')).trim()
    if (fullName.length < 2 || admissionNumber.length < 2) return setError('Enter your name and admission number.')
    await call('respond_to_activity', { p_activity_id: item.id, p_full_name: fullName, p_admission: admissionNumber, p_note: note }, () => {
      demoData.activities = demoData.activities.map((a) => a.id !== item.id ? a : {
        ...a,
        responses: [
          ...a.responses.filter((r) => !r.isYou),
          { key: 'demo-user', fullName, admissionNumber, note, placed: a.responses.some((r) => r.isYou && r.placed), isYou: true },
        ],
      })
    })
  }

  function place(item: Activity, key: string, placed: boolean) {
    void call('rep_place_response', { p_activity_id: item.id, p_key: key, p_placed: placed }, () => {
      demoData.activities = demoData.activities.map((a) => a.id !== item.id ? a : {
        ...a, responses: a.responses.map((r) => r.key === key ? { ...r, placed } : r),
      })
    })
  }

  return (
    <div>
      {error && <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      {isRep && (
        <form className="card form-stack" onSubmit={create} style={{ marginBottom: 24 }}>
          <h2 className="section-title">Post an activity</h2>
          <input name="title" className="input" placeholder="HCI group presentation" aria-label="Title" maxLength={80} />
          <textarea name="details" className="textarea" placeholder="What the group is doing" aria-label="Details" maxLength={1000} />
          <button type="submit" className="btn btn-primary">Post</button>
        </form>
      )}

      {list.length === 0 && <div className="empty-state"><h2>No activities yet</h2><p>Group work posted by your class rep appears here.</p></div>}

      {list.map((item) => {
        const mine = item.responses.find((r) => r.isYou)
        return (
          <div className="card form-stack" key={item.id} style={{ marginBottom: 24 }}>
            <h2 className="section-title">{item.title}</h2>
            <p style={{ whiteSpace: 'pre-wrap' }}>{item.details}</p>
            <p>
              {mine ? (mine.placed ? 'You are placed. Keep your note up to date.' : 'Request sent. Waiting for placement.') : 'Missed it? Request placement below.'}
              {' '}Your name and note go into the participation report for the lecturer.
            </p>
            <form className="form-stack" key={mine?.note ?? ''} onSubmit={(event) => void respond(event, item)}>
              <input name="name" className="input" placeholder="Full name" aria-label="Full name" defaultValue={mine?.fullName} maxLength={80} />
              <input name="admission" className="input" placeholder="Admission number" aria-label="Admission number" defaultValue={mine?.admissionNumber} maxLength={60} />
              <textarea name="note" className="textarea" placeholder="What you have done" aria-label="What you have done" defaultValue={mine?.note} maxLength={500} />
              <button type="submit" className="btn btn-primary">{mine ? 'Update' : 'Request placement'}</button>
            </form>
            {isRep && item.responses.map((r) => (
              <div className="roster-row" key={r.key}>
                <div className="roster-row-main">
                  <span className="roster-row-name">{r.fullName} ({r.admissionNumber})</span>
                  <span>{r.note || 'No note yet'}</span>
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => place(item, r.key, !r.placed)}>
                    {r.placed ? 'Remove' : 'Approve'}
                  </button>
                </div>
              </div>
            ))}
            {isRep && (
              <div className="action-row">
                <button type="button" className="btn btn-secondary" onClick={() => downloadCsv(`${item.title} participation`, [
                  ['Full name', 'Admission number', 'What they did'],
                  ...item.responses.filter((r) => r.placed).map((r) => [r.fullName, r.admissionNumber, r.note || 'No contribution recorded']),
                ])}>Download report</button>
                <button type="button" className="btn btn-secondary" onClick={() => {
                  if (!window.confirm('Delete this activity and its notes?')) return
                  void call('rep_delete_activity', { p_id: item.id }, () => {
                    demoData.activities = demoData.activities.filter((a) => a.id !== item.id)
                  })
                }}>Delete</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
