# Nudge

Nudge helps university students follow up unanswered issues and helps class reps organize class groups fairly.

## Features

- Public About home page covering what Nudge is, who it is for, the problem, how it works in three steps, privacy, and Groups, with smooth scrolling and gentle fade-in sections that respect reduced motion.
- Student sign-up limited to one configurable university email domain, plus a unique username.
- Student Issues page grouped into Needs action, Waiting, and Solved, with one main action per card, pre-filled Gmail compose drafts, copy text, and `mailto:` fallback.
- Class rep overview showing big totals first, a Report my own issue button (personal reports stay separate under My issues), and a filterable table sorted by students affected, with anonymous counts only when three or more distinct students report the same issue.
- Class Groups feature:
  - Any approved class rep can create an activity (for example HCI groups) with a number of groups, maximum size, deadline, and unique join code.
  - Members join with the code and enter their full name and admission number once.
  - Before the deadline, members can pick any group with space and switch.
  - Existing groups submit one form with every member's name and admission number. They go into the first empty group, blocking duplicates and oversized groups.
  - Reps can import the class list (paste lines or upload CSV) so students who have not signed up yet are included.
  - After the deadline locks choices, reps click **Place remaining students** (fills smaller groups first), review, and confirm.
  - Reps can rename groups, move or remove students, edit names and admission numbers, edit activity details, and download the final list as CSV.
- Browser-only demo mode with fake data across Issues, Class rep overview, and Groups (including a Student view / Rep view switch and deadline toggle).
- No Docker required, no Amazon Bedrock, and no paid third-party services.

## Placeholders to Update Before Launch

Two values are left as clearly marked placeholders so no email addresses or domains are invented:

1. **University email domain and office emails (frontend):** edit [src/config/university.ts](src/config/university.ts).
   - Set `ALLOWED_EMAIL_DOMAIN` (currently `'YOUR_DOMAIN'`).
   - Replace each `REPLACE_WITH_*_EMAIL` value in `UNIVERSITY_OFFICES` with official university office email addresses.
2. **Same values in Postgres (backend):** after the first deploy, add a new migration file in `migrations/` that updates `public.app_settings` (`key = 'allowed_email_domain'`) and `public.offices` (`email` per `slug`). Never edit an already applied migration.

## Privacy and Database Rules

- All tables live in `public` with Postgres Row Level Security enabled and no grants to `anon`.
- `public.issues` and `public.profiles` enforce owner-only access using `(select auth.uid()) = owner_id`.
- `public.class_reps` controls rep access. Any account listed in `public.class_reps` can view anonymous issue counts and manage group activities.
- `public.class_rep_issue_counts()` groups by `(office, topic)`, filters with `having count(distinct owner_id) >= 3`, and returns only anonymous counts and wait metrics (`avg_days_waiting`, `max_days_waiting`).
- `public.activity_roster` (which stores admission numbers) has direct access limited strictly to `public.class_reps`. Regular members cannot query `activity_roster`.
- Members read their own group and teammates through `public.get_my_group_activities()` and `public.get_my_group_teammates(activity_id)`, which return teammates' names only and never expose admission numbers or user IDs.
- All member group choices enforce `now() < deadline` on the server.
- Reps' personal issue reports stay separate from the anonymous counts view.

## Migrations

- `migrations/20261227191200_create_nudge_schema.sql`: initial schema for offices, topics, profiles, class reps, and issues.
- `migrations/20261227195000_add_groups_feature.sql`: Groups tables, private helper functions, rep and member RPCs, and longest-wait metric on `public.class_rep_issue_counts()`.

## Local Development (Without Docker)

Requirements: Node.js 22.12 or later and npm.

```bash
npm install
npm run dev
```

Build and type-check locally:

```bash
npm run build
```

## Deploying to AWS Amplify Gen 3 (`eu-north-1`)

Nudge uses AWS Amplify Gen 3 (`amplify.jsonc` and `aws amplifygen3`).

```bash
aws amplifygen3 app list --region eu-north-1
aws amplifygen3 create --name nudge --region eu-north-1
aws amplifygen3 deploy --region eu-north-1
```

If `nudge` is already taken, use `nudge-ouk`. Deploy to `production` only after checking `preview`:

```bash
aws amplifygen3 deploy -e production --region eu-north-1
```

On the Amplify free plan, unused backends pause after 7 days of inactivity, or when plan storage or monthly BCU-hour limits are reached. Resume with:

```bash
aws amplifygen3 backend resume --app nudge --region eu-north-1
```

## Adding a Class Rep Account

After a rep signs up and verifies their email on the deployed app:

```bash
aws amplifygen3 backend user get --env preview --email STUDENT_EMAIL --region eu-north-1 --output json
aws amplifygen3 db query "insert into public.class_reps (user_id, note) values ('USER_ID', 'Class rep')" --env preview --region eu-north-1
```

Without Docker or Finch, `db query` needs a local PostgreSQL 16+ client passed via `--psql` or `AWS_AMPLIFY_PSQL_BIN`.

## Checking Row Level Security

`scripts/check-rls.mjs` verifies owner-only issue access, blocked signed-out access, blocked non-rep access to anonymous counts, and blocked non-rep access to `activity_roster` (admission numbers) and rep functions. Run it only against `preview`.

## Security Notes

- Never commit `.env*`, `.secrets/`, `amplify.local.json`, or `/.amplify/`.
- Only `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are bundled into the browser build.
- Downloaded group CSV files escape cells starting with formula characters (`=`, `+`, `-`, `@`).

## License

MIT License. Copyright (c) 2026 Valentine Sidi. See [LICENSE](LICENSE).
