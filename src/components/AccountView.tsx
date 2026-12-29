import type { Office, UserProfile } from '../types'

interface AccountViewProps {
  offices: Office[]
  isDemo: boolean
  user: UserProfile
  isClassRep: boolean
  onResetDemo: () => void
  onSignOut: () => void
}

export function AccountView({
  offices,
  isDemo,
  user,
  isClassRep,
  onResetDemo,
  onSignOut,
}: AccountViewProps) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Account</h1>
          <p className="page-subtitle">
            {isDemo
              ? 'You are viewing the sample demo.'
              : 'Your Nudge profile details.'}
          </p>
        </div>
      </div>

      <div className="form-stack">
        <section className="card">
          <h2 className="section-title">Profile</h2>
          <dl className="detail-list">
            <div className="detail-item">
              <dt>Username</dt>
              <dd>{user.username}</dd>
            </div>
            <div className="detail-item">
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div className="detail-item">
              <dt>Role</dt>
              <dd>{isClassRep ? 'Student and class rep' : 'Student'}</dd>
            </div>
          </dl>
        </section>

        <section className="card">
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
        </section>

        <section className="card-soft">
          <h2 className="section-title">Session</h2>
          <div className="action-row">
            {isDemo && (
              <button type="button" className="btn btn-secondary" onClick={onResetDemo}>
                Reset demo data
              </button>
            )}
            <button type="button" className="btn btn-warning" onClick={onSignOut}>
              {isDemo ? 'Exit demo' : 'Sign out'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
