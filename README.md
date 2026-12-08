# CS 4485 – Assessment Helper

A centralized platform for managing faculty evaluations, course histories, and peer-observation workflows. The platform is proposed to replace manual scheduling and email coordination for a teaching staff by automating evaluation scheduling, generating observer lists through focus-area matching, tracking observation agreements and submissions, and presenting role-scoped dashboards to professors and the evaluation committee.

## Features

**Professor Portal**
- **My Cycle:** evaluation status from the server (Assistant: every calendar year; Associate/Full: every two years) and Step 1 course sign-up, which enters the observer pool and generates the observer list
- **Observee Status:** Step 2 (request observers from the released list), Step 3 (confirm one accepted observer), schedule the date (class meeting days/times only, before the observation deadline), pair confirmation, "Did Not Happen", "Could Not Complete Cycle"
- **My Duties:** accept/decline requests, fill in the digital evaluation (Save & Return drafts are stored on the server), mark the evaluation completed
- **My Evaluations:** submitted evaluations as observer and as observee, across terms
- **End Survey:** anonymous end-of-cycle survey, locked after the survey deadline
- **Notifications:** in-app inbox / archive, written by the server at every workflow step

**Committee / Admin Portal**
- **Live Metrics & KPIs:** eligibility accuracy, overdue count, participation, observer utilization, list sufficiency, missing observations, survey completion
- **Faculty Search:** name search, department/status filters, CSV export
- **Committee Reports:** due/overdue by hiring level, unmatched faculty, outstanding observations, observer workload (each exportable to CSV)
- **Signup Monitor:** generate or top up every observer list at once (same department, same course level, no class at that time), view/regenerate single lists, release lists, assign an observer manually (with a warning when it breaks a matching rule)
- **Deadlines:** sign-up, observation and survey deadlines for the current term (saved to the database; participants notified)
- **Template Editor:** per-term evaluation criteria saved to `backend/templates/<term>.json`
- **Digital Evaluations** and anonymous **Survey Responses**

# Getting Started

## Development and Runtime Requirements

### Runtime environments

- **Frontend:** React 19, running in a modern web browser.
- **Backend:** Node.js 20.19 or newer, with npm. The API uses Express 5 and connects to MongoDB through Mongoose.
- **Database:** MongoDB Atlas for the shared development database, or a compatible local MongoDB server.
- **Operating systems:** macOS, Windows, or Linux environments that support the required Node.js and MongoDB versions.

### Frameworks, libraries, and dependencies

Dependencies are declared in the npm package files and lockfiles. Install them through npm rather than installing packages individually.

| Component | Runtime dependencies | Development dependencies |
|---|---|---|
| Frontend | `react` `^19.2.8`, `react-dom` `^19.2.8`, `@fontsource-variable/manrope` `^5.3.0`, `@fontsource/jetbrains-mono` `^5.0.9`, `@fontsource/oswald` `^5.0.9`, `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.9` | `@types/react` `^19.2.18`, `@types/react-dom` `^19.2.7`, `@vitejs/plugin-react` `^6.1.1`, `oxlint` `^1.81.0`, `vite` `^8.3.0` |
| Backend | `dotenv` `^18.0.8`, `express` `^5.3.0`, `mongoose` `^9.11.2` | `nodemon` `^3.1.14` |

The root npm workspace manages the frontend. The backend has its own `package.json` and lockfile, so install its dependencies separately.

### Software and hardware prerequisites

- Git, Node.js 20.19 or newer, and npm (included with Node.js).
- A modern browser such as Chrome, Firefox, Safari, or Edge.
- Access to MongoDB Atlas, or MongoDB Community Server if using a local database.
- Network access from the backend to MongoDB.
- No special hardware or GPU is required. The project does not specify minimum CPU, memory, or storage requirements; a standard computer capable of running Node.js is sufficient for development.
- 
### Team setup (shared Atlas database)

For first time use follow these steps once on each computer, in order.

**1. Install dependencies.** The root install only covers the front end, so the backend needs its own install:

```bash
npm install
npm install --prefix backend
```

**2. Create `backend/.env`.** This file is git-ignored, so `git pull` does not give it to you. Copy the example:

```bash
cp backend/.env.example backend/.env
```

Then fill it in:

```
MONGODB_URI=mongodb+srv://<db-user>:<db-password>@assessmenthelper.rmnovya.mongodb.net/<db-name>?retryWrites=true&w=majority
PORT=5000
JWT_SECRET=<any long random string>
```

- The real `MONGODB_URI' is given in the README.txt that was submitted on elearning. This URI should not be shared or committed to github.
- `JWT_SECRET` can be any long random string, and each person can use their own. One way to generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

**3. Check the connection.**

```bash
npm run backend:test-db
```

The shared database is already set up and seeded, so you don't need `backend:setup-db` or `backend:seed`. They are only for a new, empty database. Running them is still safe, because seeding only fills empty collections.

If you have already completed the above steps at least once on the current system, you can skip to step 4 and on.

**4. Start both servers, each in its own terminal, and leave both running:**

```bash
npm run backend:dev     # API on http://127.0.0.1:5000  (check http://127.0.0.1:5000/api/health)
npm run dev             # app on http://localhost:5173
```

**5. Sign in.** Open http://localhost:5173 and sign in with a test account (see [Test Login](#test-login-seed-data) below).

### Local database instead (optional)

If you can't reach Atlas, you can install [MongoDB Community Server](https://www.mongodb.com/try/download/community) and run it locally:

1. Set `MONGODB_URI=mongodb://127.0.0.1:27017/assessment_helper` in `backend/.env`.
2. Run `npm run backend:setup-db`, then `npm run backend:seed`.

A local database is only on your computer, so teammates won't see your changes.

### Login troubleshooting

| What you see | Cause | Fix |
|---|---|---|
| Login fails with a 502 or a network error | The backend isn't running | Run `npm run backend:dev` in a second terminal and keep it open |
| Backend crashes with `Cannot find module 'mongoose'` (or another package) | Backend dependencies aren't installed | `npm install --prefix backend` |
| Backend logs `MONGODB_URI` missing or `JWT_SECRET` errors | `backend/.env` is missing or empty | Create it as shown in step 2. The file must be in `backend/`, not the repo root |
| Backend logs `bad auth` / `authentication failed` | Wrong database username or password in `MONGODB_URI` | Check the user under **Database Access** in Atlas, and get the current URI from the team |
| Backend logs `Could not connect to any servers` / `IP that isn't whitelisted` | Your network can't reach Atlas | The Atlas **Network Access** list allows `0.0.0.0/0` (all IPs). If it still fails, your Wi-Fi may block port 27017, so try a phone hotspot or use a local database |
| "Invalid username or password" | Wrong credentials | Use the NetID (e.g. `ddr199513`), not the full name, with password `123` |
| Changes you made don't show up for teammates | You're on a local database | Point `MONGODB_URI` at the shared Atlas cluster |

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite dev server with hot reload |
| `npm run build` | Create a production build in `frontend/dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run oxlint on the front end |
| `npm run backend:dev` / `backend:start` | Start the API (with / without auto-restart) |
| `npm run backend:test` | API tests (set `MONGODB_URI_TEST` to a local database for the end-to-end test) |
| `npm run backend:setup-db` / `backend:seed` / `backend:test-db` | Database setup, seeding, connection check |
| `npm run backend:setup-demo-logins` | Reset every professor's password to `123` (use if test logins stop working) |

## Test Login (seed data)

All seeded professors use the password `123`. Sign in with the NetID (the part of the email before `@`). For the full list of accounts, click **"click here"** under *Test credentials* on the login page. Clicking a username fills it in.

| NetID | Good for trying |
|---|---|
| `ddr199513` | Committee portal (AC member) |
| `nal595463` | Observee with a released list and two pending requests |
| `jlh753843` | Observer with an incoming request and an appointment |
| `jdf262865` | Observee with a scheduled observation |

The seed's current term is **Fall 2026** (sign-up deadline 2026-09-18 has passed, so new sign-ups are closed until the committee moves the deadline on the Deadlines tab).

## API

Endpoints, request bodies and status codes: [`backend/README.md`](backend/README.md). They follow the team's API Endpoints doc; the few additions are marked "extension" there.

## Contributing

1. Pull the latest changes: `git pull`
2. Create a feature branch: `git checkout -b <short-description>`
3. Commit your changes with a clear message
4. Push the branch and open a pull request for review before merging into `main`

## Team
- Hussnain Yasir
- Nicholas Kho
- Scott Tran
- Mikael Sagarwala
- Srikrupaa Sathiyanarayanan
- Kavyadharshini Seenuvasan
