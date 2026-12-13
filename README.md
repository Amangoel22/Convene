# Convene

**Live:** [Convene](https://convene-oxmg.onrender.com/)

<div align="center">

### The operating system for event day

**Plan the day · align the crew · keep the work moving**

</div>

> **One event. One shared picture.**
>
> Convene is an event command center that turns schedules, people, tasks, duties, resources, and event-day decisions into one coordinated workspace.

<div align="center">

![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-4169E1?logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Storage-3ECF8E?logo=supabase&logoColor=white)

</div>

<br />

<div align="center">

| 🗓️ **Schedule** |    👥 **People**     |  ✅ **Work**   |  🚨 **Issues**   |  📦 **Resources**   |
| :-------------: | :------------------: | :------------: | :--------------: | :-----------------: |
|   Run of Show   | Teams & participants | Tasks & duties | Report & resolve | Private event files |

</div>

> Convene is designed for the moment when an event stops being a plan and becomes a moving system.

## Product at a glance

```text
                         CONVENE
                            │
             ┌──────────────┼──────────────┐
             │              │              │
        PLAN THE DAY   MOVE THE WORK   SEE THE WHOLE
             │              │              │
     Run of Show      Tasks + Duties   Mission Control
     Stages + Venues  Teams + Members  Progress + Issues
             └──────────────┼──────────────┘
                            │
                 One event-scoped workspace
```

Convene replaces the mixture of spreadsheets, chat threads, shared files, and last-minute messages used to coordinate live events. Every operational record belongs to an event, and every event view is filtered through authenticated membership.

## The workspace, visually

```text
┌──────────────────────────────────────────────────────────────────────┐
│  CONVENE  /  MISSION CONTROL                         LIVE EVENT       │
├───────────────┬──────────────────────────────────────────────────────┤
│  Dashboard    │  EVENT OVERVIEW                                      │
│  Participants │  ┌────────────┐ ┌────────────┐ ┌────────────┐        │
│  Tasks        │  │ 24 people  │ │ 16 tasks   │ │ 84% on time│        │
│  Duties       │  └────────────┘ └────────────┘ └────────────┘        │
│  Teams        │                                                      │
│  Run of Show  │  ──●────────●────────○────────○──  RUN OF SHOW       │
│               │    Opening   Sessions   Build      Finale             │
│  Inventory    │                                                      │
│  Resources    │  YOUR TASKS              YOUR DUTIES                  │
│  Issues       │  □ Stage setup           09:00–10:00  Registration    │
└───────────────┴──────────────────────────────────────────────────────┘
```

The interface is intentionally organized around three questions: **what is happening now, who owns the next action, and what changed?**

## What the product does

| Area            | What users can do                                                                | Primary users            |
| --------------- | -------------------------------------------------------------------------------- | ------------------------ |
| Mission Control | See current stage, progress, assigned work, and operational focus                | Organizing team          |
| Run of Show     | Build stages with exact start/end timestamps, venues, status, and handoffs       | Organizers               |
| Teams           | Create organizing teams, members, access levels, and invite keys                 | Organizers               |
| Participants    | Import, export, register, group by team code, check in, and verify QR codes      | Organizers               |
| Tasks           | Assign multiple people, edit descriptions and track status, priority and dates      | Organizers and assignees |
| Duties          | Create shifts with times, venues, notes and multiple assignees | Organizers and assignees |
| Inventory       | Maintain event equipment and operational stock                                   | Organizers               |
| Resources       | Upload private PDF, image, CSV, XLS, and XLSX files up to 5 MB                   | Organizers               |
| Issues          | Report incidents, track progress and record fixes or incorrect reports                 | Event members            |

The workspace has two access levels per event. **Organizers** manage the event. **Members** can view event information, report issues and update their own assigned work. Organizers can assign themselves alongside other people. Assignment leaves task status unchanged.

The dashboard shows times in IST and tracks progress across all event days. Each stage has equal weight. Progress pauses between stages and resumes when the next stage starts. Open a personal task or shift card to see the matching filtered list. The question mark in the navbar explains each page’s terms.

New issues start **Open**. Organizers can mark them **In Progress**, then record a fix with **Mark fixed** or dismiss an incorrect report with **Close**. Both outcomes require a note and remain in the issue history.

## The core event loop

```mermaid
flowchart LR
    A[Create or join event] --> B[Build teams and members]
    B --> C[Add venues and stages]
    C --> D[Assign tasks and duties]
    D --> E[Run the event]
    E --> F[Track progress and check-ins]
    F --> G[Report and close issues]
    G --> H[Export event records]
```

## Architecture

```mermaid
flowchart TB
    Browser[React + Vite SPA]
    Browser -->|JWT / JSON / multipart| API[Node.js + Express API]
    API --> Auth[JWT + bcrypt authentication]
    API --> Guard[Membership and organizer access checks]
    Guard --> Prisma[Prisma ORM]
    Prisma --> DB[(PostgreSQL)]
    API --> Storage[Supabase Storage]
    Storage --> Signed[Short-lived signed URLs]
    API --> Signed
```

### Security boundary

The backend is the source of truth for authorization. Frontend role state only controls the experience; every protected API request checks the JWT, exact event membership, and organizer access where required.

```text
request
  └─ authenticate JWT
      └─ resolve event / target record
          └─ verify EventMembership
              └─ verify organizer access when required
                  └─ validate input
                      └─ Prisma / Storage operation
```

## Screens and user journeys

```text
PUBLIC
Landing ──> Login / Register
                  │
                  ├── Create event ──> Onboarding ──> Dashboard
                  └── Join event ────> Event selection ─> Dashboard

ORGANIZER WORKSPACE
Dashboard ─┬─ Participants ─ Teams ─ Run of Show
           ├─ Tasks ─ Duties ─ Inventory
           ├─ Resources ─ Issues
           └─ Settings / theme preferences

PARTICIPANT EXPERIENCE
Event dashboard ──> schedule, venues, assigned work, QR/check-in context
```

## Visual system

Choose a theme from the navbar palette or Settings. The choice is saved on the current device.

- **Light** — Warm Copper, Forest Authority, Obsidian Copper, Plum Prestige, Nordic Marigold and Blue Daylight.
- **Dark** — Midnight (navy and sky blue), Graphite (charcoal and sage), Ember (espresso and apricot), Grove (pine and mint) and Orchid (plum and pink).

- Themes: `frontend/src/constants/conveneTheme.js`
- Shared colors: `frontend/src/constants/colors.js`
- Typography: `frontend/src/constants/typography.js`
- CSS variables: `frontend/src/styles/convene-theme.css`
- Theme choice is persisted locally as `convene_palette`.
- The favicon is fixed black; the in-app mark follows the selected palette.

## Import and storage flow

```mermaid
sequenceDiagram
    participant U as Organizer
    participant UI as React UI
    participant API as Express API
    participant DB as PostgreSQL
    participant S as Supabase Storage

    U->>UI: Select workbook or resource
    UI->>API: Authenticated multipart request
    API->>API: Validate event, role, type, and size
    API->>S: Upload event-scoped object
    API->>DB: Store metadata and object path
    API-->>UI: Return records / signed URL
```

Supported resource files: `PDF`, `JPG`, `PNG`, `CSV`, `XLS`, and `XLSX`, maximum 5 MB per file.

Participant imports use one worksheet. A consistent `teamCode` groups people into the same participant team, so display-name variations do not split a team accidentally.

## Technology and libraries

### Frontend

| Library                   | Role                                         |
| ------------------------- | -------------------------------------------- |
| React 19                  | Component-based interface                    |
| Vite                      | Development server and production bundling   |
| React Router              | SPA routing and protected routes             |
| Zustand                   | Session, active-event, role, and theme state |
| Framer Motion             | Page transitions and landing-page motion     |
| Tailwind CSS              | Utility styling                              |
| `clsx` + `tailwind-merge` | Conditional class composition                |
| Lucide React              | Icon system                                  |

### Backend

| Library                   | Role                                   |
| ------------------------- | -------------------------------------- |
| Express                   | HTTP API and routing                   |
| Prisma + `@prisma/client` | PostgreSQL access and migrations       |
| `jsonwebtoken`            | Session tokens                         |
| `bcryptjs`                | Password hashing                       |
| `helmet`                  | HTTP security headers                  |
| `cors`                    | Frontend origin policy                 |
| `multer`                  | Multipart upload parsing               |
| `@supabase/supabase-js`   | Private object storage and signed URLs |
| `xlsx` / SheetJS          | Excel and CSV import/export            |

## Repository map

```text
Convene/
├── frontend/
│   ├── src/pages/              Product screens
│   ├── src/components/         Shared UI and layout
│   ├── src/constants/          UI status, storage, typography, and theme values
│   ├── src/styles/             Global, theme, landing, login styles
│   └── public/                 Browser assets and favicon
├── backend/
│   ├── src/routes/             Event-scoped API routes
│   ├── src/middlewares/        Authentication and authorization
│   ├── prisma/schema.prisma    Database source of truth
│   ├── prisma/migrations/      Database migrations
│   └── src/utils/workbook.js   Spreadsheet conversion helpers
├── docs/                       Detailed project documentation
├── outputs/                    Generated import samples and inspections
└── README.md                   This visual project handoff
```

## Local development

### Requirements

- Node.js 22 or newer
- npm
- PostgreSQL or Supabase
- Supabase Storage bucket named `event-resources` for resource uploads

### Install and configure

```bash
npm install
cp backend/.env.example backend/.env
```

Backend environment: `backend/.env`

```env
PORT
NODE_ENV
CLIENT_URL
DATABASE_URL
JWT_SECRET
SESSION_MINUTES
BCRYPT_SALT_ROUNDS
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_STORAGE_BUCKET
```

Frontend environment: `frontend/.env`

```env
VITE_API_URL
```

Set `DATABASE_URL` and a private `JWT_SECRET` before starting the API. From the repository root, generate the client after schema changes.

```bash
(cd backend && npx prisma generate)
```

The migration history assumes existing tables. For a **new, empty local development database only**, use `(cd backend && npx prisma db push)` to create the schema. This does not install migration-specific SQL such as row-level security. For existing databases, verify the migration history before applying outstanding SQL. Multi-assignee tasks require `_AdditionalTaskMembers` and issue dismissal requires the `Closed` enum value. Check for manually applied changes before running migrations.

Start the workspaces in separate terminals. The backend watches for code changes on port 8000 by default. Restart any older backend process once to enable watch mode.

```bash
npm run dev:backend
npm run dev:frontend
```

Open `http://localhost:5173`.

### Seed development data

```bash
npm run seed --workspace convene-backend
```

Only seed a disposable development database. The separate `seed:demo` script is empty.

## Session security rollout

1. Apply `backend/prisma/migrations/202612120003_session_version/migration.sql` through the database migration process and regenerate Prisma. Deploy both builds together. Old sessions expire on rollout.
2. Set `NODE_ENV=production`, a fresh private `JWT_SECRET` generated with `openssl rand -hex 32`, and the exact HTTPS frontend origin as `CLIENT_URL`. Set `VITE_API_URL` before building. Use same-site HTTPS domains or a same-origin proxy to avoid third-party cookie blocking. Development and tests use an ephemeral key if no strong key is configured.
3. Send requests with credentials and `X-Convene-Request: 1`. Sessions last seven days by default. SESSION_MINUTES accepts 1–10080. Sign out revokes the current session. Use Sign out everywhere in Settings to revoke every session. Changing a password issues a fresh cookie only to the current browser.
4. Apply the generated `frontend/dist/_headers` values to all paths in the static host settings if it does not consume that file. Check the deployed HTML response headers.
5. Set `TRUST_PROXY_HOPS` only for a known fixed chain of trusted proxies with no shorter route to the app. Otherwise leave it unset. Limits are per process, 60 attempts per IP and 15 per email or password-change account in 15 minutes. Use a shared limiter when scaling out.
6. Imported records have no login by default. Existing accounts using retired seed or import passwords need verified recovery before sign-in. Development seeding requires a private `SEED_ORGANIZER_PASSWORD` and deletes existing data.

## Render deployment topology

```text
                         Git repository
                         /            \
                        /              \
       Render Static Site              Render Web Service
       frontend/dist                   backend/src/server.js
       CDN + React Router              Express + Prisma
              │                              │
              └──── VITE_API_URL ────────────┘
                                             │
                               PostgreSQL + Supabase Storage
```

### Frontend Static Site

- Root directory: `frontend`
- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Variable: `VITE_API_URL`
- Rewrite: `/*` → `/index.html`

### Backend Web Service

- Root directory: `backend`
- Build command: `npm install && npx prisma generate`
- Start command: `node src/server.js`
- Variables: `NODE_ENV`, `CLIENT_URL`, `DATABASE_URL`, `JWT_SECRET`, and Supabase settings

Never put `DATABASE_URL`, `JWT_SECRET`, or `SUPABASE_SERVICE_ROLE_KEY` in the frontend. Only `VITE_` variables are compiled into browser code.

## Validation

```bash
npm run build
npm run lint
npm test --workspace frontend
git diff --check
```

Backend integration tests create and delete records. Set `DATABASE_URL` to a dedicated, disposable test database with the current schema before running `npm test --workspace backend`. Use test-only storage credentials.

## Documentation index

- [Product scope](docs/01-scope.md)
- [Architecture](docs/02-architecture.md)
- [Database model](docs/03-database.md)
- [Permissions](docs/04-permissions.md)
- [Workflows](docs/05-workflows.md)
- [API contract](docs/06-api.md)
- [Local setup](docs/07-setup.md)
- [Deployment](docs/08-deployment.md)
- [Import/export](docs/09-import-export.md)
- [Themes and UI](docs/10-themes.md)

## Joining an organizing team

Each key belongs to one roster entry for one event. Use it at registration or sign in and choose **Join Existing Event** in the event menu. The account phone must match the roster. Missing or incorrect numbers require correction by a lead. Registration alone does not verify ownership of a phone number.

The applicant receives a private confirmation code under **Join Existing Event**. A lead opens **Teams → Refresh requests**, contacts the person in person or through a previously known channel, confirms the account email and enters the code. Check the access level before approving. Never rely on an unsolicited message containing a code. Requests expire after 24 hours. Rejecting a request or regenerating the key invalidates the request and replaces the key. Approval applies only to the indicated event. Once approved, the applicant refreshes and selects that event without using a key again.

Red names identify unlinked crew or imported participant placeholders. A crew member may already have a Convene account while awaiting approval for this event. Participant check-in and organizing access are separate.

Before deploying, apply the event join requests migration and regenerate the Prisma client. Keep JWT_SECRET consistent across API instances. Newly set passwords must have at least eight characters and fit within 72 UTF-8 bytes. Retired shared passwords are blocked.
