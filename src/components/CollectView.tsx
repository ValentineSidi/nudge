import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { friendlyDataError, getBackend } from '../lib/backend'
import { demoData, downloadCsv, type Collection } from '../lib/classData'

export function CollectView({ demo, isRep }: { demo: boolean; isRep: boolean }) {
  const [list, setList] = useState<Collection[]>(demo ? demoData.collections : [])
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [done, setDone] = useState<number | null>(null)

  const key = (id: number, unit: string) => `${id}|${unit}`

  function tap(id: number, unit: string) {
    setDone(null)
    setPicked((now) => {
      const next = { ...now }
      if (next[key(id, unit)]) delete next[key(id, unit)]
      else next[key(id, unit)] = 'CAT'
      return next
    })
  }

  const load = useCallback(async () => {
    if (demo) return setList([...demoData.collections])
    const { data, error: rpcError } = await getBackend().rpc('get_collections')
    if (rpcError) return setError(friendlyDataError(rpcError))
    setList((data ?? []) as Collection[])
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
    const units = String(data.get('units')).split('\n').map((u) => u.trim()).filter(Boolean)
    const closes = new Date(String(data.get('closes')))
    if (title.length < 3 || units.length === 0 || !(closes.getTime() > Date.now())) {
      return setError('Add a title, at least one unit and a closing date in the future.')
    }
    const ok = await call('rep_create_collection', { p_title: title, p_units: units, p_closes_at: closes.toISOString() }, () => {
      demoData.collections = [{ id: Date.now(), title, units, closesAt: closes.toISOString(), entries: [] }, ...demoData.collections]
    })
    if (ok) form.reset()
  }

  async function submit(event: FormEvent<HTMLFormElement>, item: Collection) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const fullName = String(data.get('name')).trim()
    const admissionNumber = String(data.get('admission')).trim()
    if (fullName.length < 2 || admissionNumber.length < 2) return setError('Enter your name and admission number.')
    const chosen = item.units.filter((unit) => picked[key(item.id, unit)])
    if (chosen.length === 0) return setError('Tap at least one unit that is missing marks.')
    for (const unit of chosen) {
      const missing = picked[key(item.id, unit)]
      const ok = await call('submit_collection_entry', {
        p_collection_id: item.id, p_full_name: fullName, p_admission: admissionNumber, p_unit: unit, p_missing: missing,
      }, () => {
        demoData.collections = demoData.collections.map((c) => c.id !== item.id ? c : {
          ...c,
          entries: [
            ...c.entries.filter((e) => !(e.admissionNumber === admissionNumber && e.unit === unit)),
            { id: Date.now() + c.entries.length, fullName, admissionNumber, unit, missing, mine: true },
          ],
        })
      })
      if (!ok) return
    }
    setPicked({})
    setDone(item.id)
  }

  return (
    <div>
      {error && <div className="notice-yellow" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      {isRep && (
        <form className="card form-stack" onSubmit={create} style={{ marginBottom: 24 }}>
          <h2 className="section-title">Open a collection form</h2>
          <div className="field">
            <label htmlFor="collect-title">Title</label>
            <input id="collect-title" name="title" className="input" maxLength={80} placeholder="Missing marks" />
          </div>
          <div className="field">
            <label htmlFor="collect-units">Units for this semester and last semester, one per line</label>
            <textarea id="collect-units" name="units" className="textarea" />
          </div>
          <div className="field">
            <label htmlFor="collect-closes">Closes on</label>
            <input id="collect-closes" name="closes" type="datetime-local" className="input" />
          </div>
          <button type="submit" className="btn btn-primary">Open form</button>
        </form>
      )}

      {list.length === 0 && <div className="empty-state"><h2>No open forms</h2><p>Forms from your class rep appear here.</p></div>}

      {list.map((item) => {
        const open = new Date(item.closesAt).getTime() > Date.now()
        return (
          <div className="card form-stack" key={item.id} style={{ marginBottom: 24 }}>
            <h2 className="section-title">{item.title}</h2>
            <p>{open ? 'Closes' : 'Closed'} {new Date(item.closesAt).toLocaleString()}. Only class reps see what you submit.</p>
            {open && (
              <form className="form-stack" onSubmit={(event) => void submit(event, item)}>
                <input name="name" className="input" placeholder="Full name" aria-label="Full name" maxLength={80} />
                <input name="admission" className="input" placeholder="Admission number" aria-label="Admission number" maxLength={60} />
                <p>Tap every unit that is missing marks.</p>
                {item.units.map((unit) => {
                  const chosen = picked[key(item.id, unit)]
                  return (
                    <div className="action-row" key={unit}>
                      <button type="button" aria-pressed={Boolean(chosen)} style={{ flex: 1 }}
                        className={`btn ${chosen ? 'btn-primary' : 'btn-secondary'}`} onClick={() => tap(item.id, unit)}>
                        {unit}
                      </button>
                      {chosen && (
                        <select className="select" style={{ width: 'auto' }} aria-label={`What is missing in ${unit}`} value={chosen}
                          onChange={(e) => setPicked((now) => ({ ...now, [key(item.id, unit)]: e.target.value }))}>
                          <option>CAT</option><option>Exam</option><option>Both</option>
                        </select>
                      )}
                    </div>
                  )
                })}
                <button type="submit" className="btn btn-primary">Submit</button>
              </form>
            )}
            {done === item.id && <p role="status"><strong>Sent. Your class rep has it.</strong></p>}
            <h3>{isRep ? `${item.entries.length} entries` : 'What you sent'}</h3>
            {item.entries.filter((e) => isRep || !demo || e.mine).map((e) => (
              <div className="roster-row" key={e.id}>
                <div className="roster-row-main">
                  <span className="roster-row-name">{e.fullName} ({e.admissionNumber})</span>
                  <span>{e.unit}: {e.missing}</span>
                </div>
              </div>
            ))}
            {isRep && (
              <div className="action-row">
                <button type="button" className="btn btn-secondary" onClick={() => downloadCsv(item.title, [
                  ['Full name', 'Admission number', 'Unit', 'Missing'],
                  ...item.entries.map((e) => [e.fullName, e.admissionNumber, e.unit, e.missing]),
                ])}>Download list</button>
                <button type="button" className="btn btn-secondary" onClick={() => {
                  if (!window.confirm('Delete this form and all its entries?')) return
                  void call('rep_delete_collection', { p_id: item.id }, () => {
                    demoData.collections = demoData.collections.filter((c) => c.id !== item.id)
                  })
                }}>Delete form</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
