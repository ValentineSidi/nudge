import { useEffect } from 'react'
import { IconCheck } from './Icons'

interface AboutViewProps {
  onSignUp: () => void
  onSignIn: () => void
  onTryDemo: () => void
}

export function AboutView({ onSignUp, onSignIn, onTryDemo }: AboutViewProps) {
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const elements = Array.from(document.querySelectorAll('.reveal'))

    const revealVisible = () => {
      const cutoff = window.innerHeight + 60
      for (const el of elements) {
        if (el.getBoundingClientRect().top < cutoff) {
          el.classList.add('is-visible')
        }
      }
    }

    if (prefersReduced || !('IntersectionObserver' in window)) {
      for (const el of elements) el.classList.add('is-visible')
      return
    }

    revealVisible()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.01 }
    )

    for (const el of elements) {
      if (!el.classList.contains('is-visible')) observer.observe(el)
    }

    const onJumpOrScroll = () => revealVisible()
    window.addEventListener('scroll', onJumpOrScroll, { passive: true })
    window.addEventListener('hashchange', onJumpOrScroll)

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onJumpOrScroll)
      window.removeEventListener('hashchange', onJumpOrScroll)
    }
  }, [])

  return (
    <div className="about-page">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#top">
            <span className="brand-mark" aria-hidden="true">N</span>
            <span className="brand-name">Nudge</span>
          </a>

          <nav className="desktop-nav" aria-label="Page sections">
            <a className="nav-btn" href="#problem">The problem</a>
            <a className="nav-btn" href="#how">How it works</a>
            <a className="nav-btn" href="#privacy">Privacy</a>
            <a className="nav-btn" href="#groups">Groups</a>
          </nav>

          <div className="topbar-actions">
            <button type="button" className="btn btn-sm btn-on-dark-outline" onClick={onSignIn}>
              Sign in
            </button>
            <button type="button" className="btn btn-sm btn-on-dark" onClick={onTryDemo}>
              Try demo
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="about-hero">
          <div>
            <span className="tag tag-lime">For university students and class reps</span>
            <h1 className="about-hero-title">
              Keep unanswered university issues moving.
            </h1>
            <p className="about-hero-lead">
              Nudge helps students report delayed issues, send a ready email draft to the right office, and count how many days they wait. Class reps get anonymous totals for shared problems and a simple way to form class groups.
            </p>
            <div className="about-cta-row">
              <button type="button" className="btn btn-primary" onClick={onSignUp}>
                Sign up
              </button>
              <button type="button" className="btn btn-secondary" onClick={onTryDemo}>
                Try demo
              </button>
            </div>
          </div>

          <div className="about-hero-panel" aria-label="Example student summary">
            <div className="about-mini-card">
              <span>Missing exam mark</span>
              <span className="tag tag-yellow">9 days waiting</span>
            </div>
            <div className="about-mini-card">
              <span>LMS units missing</span>
              <span className="tag tag-lime">Sent 2 days ago</span>
            </div>
            <div className="about-mini-card">
              <span>Interim transcript</span>
              <span className="tag tag-mint">Solved in 7 days</span>
            </div>
            <div className="about-mini-card">
              <span>HCI groups</span>
              <span className="tag tag-lime">Group 1 · 3 of 4</span>
            </div>
          </div>
        </section>

        <div className="about-band about-band-tint" id="who">
          <section className="about-section reveal">
            <h2 className="about-section-title">Who Nudge is for</h2>
            <div className="two-col-grid">
              <div className="card">
                <h3 className="section-title">Students</h3>
                <p style={{ margin: 0 }}>
                  Anyone waiting on missing marks, fee updates, portal access, transcripts, or general help. Keep all your reports and follow-ups in one place instead of losing them in old email threads.
                </p>
              </div>
              <div className="card">
                <h3 className="section-title">Class reps</h3>
                <p style={{ margin: 0 }}>
                  Spot when the same issue affects several classmates without reading anyone's private message, and run fair group sign-ups with deadlines and a final download list. Reps can report their own personal issues too.
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="about-band" id="problem">
          <section className="about-section reveal">
            <h2 className="about-section-title">The problem</h2>
            <p className="about-section-lead">
              A student sends an email about a missing mark or a fee delay. A week goes by with no reply. Five other classmates have the same problem, yet everyone follows up alone and nobody has the full picture.
            </p>
            <p className="about-section-lead" style={{ marginBottom: 0 }}>
              Group work creates the same mess in class chats: duplicate names, groups over the size limit, and students who joined late getting left out.
            </p>
          </section>
        </div>

        <div className="about-band about-band-tint" id="how">
          <section className="about-section reveal">
            <h2 className="about-section-title">How it works in three steps</h2>
            <div className="three-col-grid">
              <article className="step-card">
                <span className="step-number is-mint">1</span>
                <h3>Write down the issue</h3>
                <p>
                  Pick the right office and topic, then add a short title and the key details so nothing gets forgotten.
                </p>
              </article>

              <article className="step-card">
                <span className="step-number is-lime">2</span>
                <h3>Open your email draft</h3>
                <p>
                  Nudge prepares a polite message in Gmail or your phone mail app. Send it when ready and mark it as sent.
                </p>
              </article>

              <article className="step-card">
                <span className="step-number is-yellow">3</span>
                <h3>Follow up until solved</h3>
                <p>
                  See every report sorted into Needs action, Waiting, and Solved, with a clear day count and a one-tap follow-up draft.
                </p>
              </article>
            </div>
          </section>
        </div>

        <div className="about-band" id="privacy">
          <section className="about-section reveal">
            <h2 className="about-section-title">Privacy built in</h2>
            <ul className="feature-list">
              <li>
                <span className="feature-bullet" aria-hidden="true"><IconCheck size={16} /></span>
                <span>Only you can read, edit, or delete your own issue reports.</span>
              </li>
              <li>
                <span className="feature-bullet" aria-hidden="true"><IconCheck size={16} /></span>
                <span>Class reps only see anonymous counts when three or more students report the same issue.</span>
              </li>
              <li>
                <span className="feature-bullet" aria-hidden="true"><IconCheck size={16} /></span>
                <span>In Groups, classmates only see your group and teammates' names. Only the class rep can see admission numbers.</span>
              </li>
              <li>
                <span className="feature-bullet" aria-hidden="true"><IconCheck size={16} /></span>
                <span>A rep's own personal issues stay separate from the class counts view.</span>
              </li>
            </ul>
          </section>
        </div>

        <div className="about-band about-band-tint" id="groups">
          <section className="about-section reveal">
            <h2 className="about-section-title">Groups for your class</h2>
            <p className="about-section-lead">
              A class rep sets up an activity like HCI groups with a group count, maximum size, and deadline. Students join once with a short code, pick or switch groups before the deadline, or register an already formed group in one form.
            </p>
            <div className="two-col-grid">
              <div className="card">
                <h3 className="section-title">For students</h3>
                <p style={{ margin: 0 }}>
                  Enter your full name and admission number once. Pick any group with open space, switch before the deadline, or register your full group together without duplicates.
                </p>
              </div>
              <div className="card">
                <h3 className="section-title">For class reps</h3>
                <p style={{ margin: 0 }}>
                  Add students who have not signed up yet. Once the deadline locks choices, place remaining students into smaller groups first, review and confirm, edit any group, and download the final list as a spreadsheet file.
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="about-footer-cta">
          <section className="about-section reveal">
            <h2 className="about-section-title">Ready to try Nudge?</h2>
            <p className="about-section-lead">
              Sign up with your university email, or open the demo to explore issues, the class rep overview, and Groups with fake sample data.
            </p>
            <div className="about-cta-row">
              <button type="button" className="btn btn-primary" onClick={onSignUp}>
                Sign up
              </button>
              <button type="button" className="btn btn-on-dark" onClick={onTryDemo}>
                Try demo
              </button>
            </div>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>Nudge</span>
          <span>Made for students and class reps</span>
        </div>
      </footer>
    </div>
  )
}
