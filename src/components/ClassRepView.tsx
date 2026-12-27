import { useMemo, useState } from 'react'
import type { ClassRepCount } from '../types'
import { IconAlert, IconLock, IconPlus } from './Icons'

interface ClassRepViewProps {
  isAuthorized: boolean
  loading: boolean
  error: string | null
  counts: ClassRepCount[]
  onRefresh: () => void
  onReportOwnIssue: () => void
}

type SortKey = 'students' | 'waiting' | 'longest'

export function ClassRepView({
  isAuthorized,
  loading,
  error,
  counts,
  onRefresh,
  onReportOwnIssue,
}: ClassRepViewProps) {
  const [search, setSearch] = useState('')
  const [officeFilter, setOfficeFilter] = useState('all')
  const [waitFilter, setWaitFilter] = useState<'all' | 'waiting'>('all')
  const [sortBy, setSortBy] = useState<SortKey>('students')

  const totalReports = counts.reduce((sum, row) => sum + row.studentCount, 0)
  const totalWaiting = counts.reduce((sum, row) => sum + row.activeCount, 0)
  const longestWait = counts.reduce((max, row) => Math.max(max, row.maxDaysWaiting), 0)

  const officeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of counts) {
      map.set(row.officeSlug, row.officeName)
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }))
  }, [counts])

  const filteredRows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const list = counts.filter((row) => {
      if (officeFilter !== 'all' && row.officeSlug !== officeFilter) return false
      if (waitFilter === 'waiting' && row.activeCount === 0) return false
      if (
        needle &&
        !row.topicLabel.toLowerCase().includes(needle) &&
        !row.officeName.toLowerCase().includes(needle)
      ) {
        return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'waiting') {
        return b.activeCount - a.activeCount || b.studentCount - a.studentCount
      }
      if (sortBy === 'longest') {
        return b.maxDaysWaiting - a.maxDaysWaiting || b.studentCount - a.studentCount
      }
      return b.studentCount - a.studentCount || b.maxDaysWaiting - a.maxDaysWaiting
    })
  }, [counts, officeFilter, search, sortBy, waitFilter])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Class rep overview</h1>
          <p className="privacy-line" style={{ marginTop: 8, marginBottom: 0 }}>
            Only issues reported by 3 or more students appear here. Names and details stay hidden.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={onReportOwnIssue}>
            <IconPlus size={18} />
            Report my own issue
          </button>
          {isAuthorized && (
            <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
              Refresh
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card-soft">Loading anonymous counts...</div>
      ) : !isAuthorized ? (
        <div className="empty-state">
          <div style={{ display: 'inline-flex', marginBottom: 12 }}>
            <IconLock size={28} />
          </div>
          <h2>Class rep access only</h2>
          <p>
            Only approved class reps can open these class totals. You can still report and follow your own issues under My issues.
          </p>
          <button type="button" className="btn btn-primary" onClick={onReportOwnIssue}>
            <IconPlus size={18} />
            Report my own issue
          </button>
        </div>
      ) : error ? (
        <div className="notice-yellow" role="alert">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : (
        <>
          <section className="totals-grid" aria-label="Class totals">
            <div className="total-card">
              <p className="total-label">Total reports</p>
              <p className="total-value">{totalReports}</p>
            </div>
            <div className="total-card is-lime">
              <p className="total-label">Issues shown</p>
              <p className="total-value">{counts.length}</p>
            </div>
            <div className="total-card is-yellow">
              <p className="total-label">Still waiting</p>
              <p className="total-value">{totalWaiting}</p>
            </div>
            <div className="total-card is-mint">
              <p className="total-label">Longest wait</p>
              <p className="total-value">
                {longestWait}d
              </p>
            </div>
          </section>

          <p className="field-hint" style={{ marginBottom: 18 }}>
            Your personal reports stay separate under My issues.
          </p>

          <div className="filter-bar" role="region" aria-label="Filter class issues">
            <div className="field">
              <label htmlFor="rep-search">Search</label>
              <input
                id="rep-search"
                className="input"
                type="search"
                placeholder="Search issue or office"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="rep-office">Office</label>
              <select
                id="rep-office"
                className="select"
                value={officeFilter}
                onChange={(e) => setOfficeFilter(e.target.value)}
              >
                <option value="all">All offices</option>
                {officeOptions.map((office) => (
                  <option key={office.slug} value={office.slug}>
                    {office.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="rep-status">Status</label>
              <select
                id="rep-status"
                className="select"
                value={waitFilter}
                onChange={(e) => setWaitFilter(e.target.value as 'all' | 'waiting')}
              >
                <option value="all">All recurring issues</option>
                <option value="waiting">Still waiting only</option>
              </select>
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="empty-state">
              <h2>No matching issues</h2>
              <p>Try clearing your filters or check back after more students report an issue.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Issue</th>
                    <th scope="col">Office</th>
                    <th scope="col">
                      <button
                        type="button"
                        className="rep-table-sort"
                        onClick={() => setSortBy('students')}
                      >
                        Students affected{sortBy === 'students' ? ' (sorted)' : ''}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className="rep-table-sort"
                        onClick={() => setSortBy('waiting')}
                      >
                        Still waiting{sortBy === 'waiting' ? ' (sorted)' : ''}
                      </button>
                    </th>
                    <th scope="col">
                      <button
                        type="button"
                        className="rep-table-sort"
                        onClick={() => setSortBy('longest')}
                      >
                        Longest wait{sortBy === 'longest' ? ' (sorted)' : ''}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={`${row.officeSlug}-${row.topicKey}`}>
                      <td><strong>{row.topicLabel}</strong></td>
                      <td>{row.officeName}</td>
                      <td>
                        <span className="tag tag-lime">{row.studentCount}</span>
                      </td>
                      <td>
                        {row.activeCount > 0 ? (
                          <span className="tag tag-yellow">{row.activeCount}</span>
                        ) : (
                          <span className="tag tag-mint">0</span>
                        )}
                      </td>
                      <td>
                        <strong>
                          {row.maxDaysWaiting} {row.maxDaysWaiting === 1 ? 'day' : 'days'}
                        </strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
