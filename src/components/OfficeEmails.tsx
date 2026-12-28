import { useState } from 'react'
import { friendlyDataError, getBackend } from '../lib/backend'
import type { AppMode, Office } from '../types'

export function OfficeEmails({ mode, offices, onSaved }: {
  mode: AppMode; offices: Office[]; onSaved: (office: Office) => void
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)

  async function save(office: Office) {
    const email = (drafts[office.slug] ?? '').trim().toLowerCase()
    setMessage(null)
    if (!/^[^@\s,;?&]+@[^@\s,;?&]+\.[^@\s,;?&]+$/.test(email)) {
      return setMessage(`Enter one valid email address for ${office.name}.`)
    }
    if (mode === 'live') {
      const { error } = await getBackend().rpc('rep_save_office', {
        p_slug: office.slug, p_name: office.name, p_email: email,
      })
      if (error) return setMessage(friendlyDataError(error))
    }
    onSaved({ ...office, email })
    setMessage(`Saved the email for ${office.name}.`)
  }

  return (
    <section className="card form-stack" style={{ marginTop: 28 }}>
      <div>
        <h2 className="section-title">Office emails</h2>
        <p style={{ margin: 0 }}>Use official university addresses. Students' drafts are sent to these.</p>
      </div>
      {message && <div className="notice-info" role="status">{message}</div>}
      {offices.map((office) => (
        <div className="field" key={office.slug}>
          <label htmlFor={`office-${office.slug}`}>{office.name}</label>
          <div className="action-row">
            <input
              id={`office-${office.slug}`} className="input" type="email" style={{ flex: '1 1 240px', width: 'auto' }}
              placeholder="Not set yet"
              value={drafts[office.slug] ?? (office.email.includes('@') ? office.email : '')}
              onChange={(e) => setDrafts({ ...drafts, [office.slug]: e.target.value })}
            />
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => void save(office)}>Save</button>
          </div>
        </div>
      ))}
    </section>
  )
}
