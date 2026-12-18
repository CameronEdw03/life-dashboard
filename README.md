# Life Dashboard

A personal productivity platform for keeping track of college classes, assignments, deadlines and notes in one place. It's a full-stack app with a FastAPI + PostgreSQL backend and a React + Tailwind CSS frontend. It runs on Kubernetes (minikube) with TLS, health probes and a CronJob that sends reminders.

The first module, **Study Companion**, is working end to end. You can sign up, add classes with syllabi, track assignments on a calendar, leave notes and get reminder pop-ups.

## Features

### Today (home page)
- Greeting plus counts for **Overdue**, **Due today**, **Next 7 days** and **Done this week**
- Assignments grouped into Overdue, Today, Tomorrow, Next 7 days, Later and No due date
- Mark assignments complete from the list, with **Undo**
- Progress bars for each class

### Classes
- Create, edit and delete classes (subject, professor, details)
- Upload a PDF syllabus when you create a class, or later; download or delete it
- Each class gets its own color, used across the app

### Assignments
- Create, edit, complete and delete assignments, with a due date and a type (homework, quiz, exam, project, reading, other)
- **Paste a list:** paste lines like `HW 3 due Feb 12 5pm` or `Quiz 2 – 2/17 9:30am`. The app finds the dates and types, shows an editable preview, and adds them all at once.
- Notes on each assignment

### Calendar
- Month view with every assignment, color-coded by class
- **Drag an assignment to another day** to reschedule it. It keeps its time of day, and you can Undo.
- Upcoming list beside the calendar

### Reminders
- Add reminders when you create an assignment, or later (15 min, 1 hr, 3 hr, 1 day, 2 days or 1 week before it's due)
- A Kubernetes CronJob checks for due reminders every minute
- The frontend shows a pop-up and plays a short sound when a reminder goes off. The sound can be turned off.

### General
- Accounts with Argon2-hashed passwords and JWT authentication. Each user sees only their own data.
- Light, dark and system themes
- Deletes can be undone for 5 seconds instead of asking for confirmation
- Responsive layout with a mobile nav bar

## Technology Stack

| Area | Technology |
|---|---|
| Backend | Python, FastAPI, SQLModel, Uvicorn |
| Auth | JWT (PyJWT), Argon2 password hashing (pwdlib) |
| Database | PostgreSQL 17 (SQLite fallback for quick local runs) |
| Frontend | React 19, Vite, Tailwind CSS v4, React Router |
| Testing | pytest (backend), Vitest (frontend) |
| Containers | Docker, Docker Compose |
| Orchestration | Kubernetes (minikube), NGINX Ingress |
| TLS | mkcert (locally trusted certificate for `study.local`) |

## Architecture

```text
                 https://study.local
                         │
                ┌────────▼────────┐
                │  NGINX Ingress  │  TLS termination, HTTP → HTTPS redirect
                └───┬─────────┬───┘
            /api/*  │         │  /*
          ┌─────────▼──┐   ┌──▼──────────────┐
          │  FastAPI   │   │ React frontend  │  nginx (unprivileged), 2 replicas
          │   (api)    │   └─────────────────┘
          └─────┬──────┘
                │
          ┌─────▼──────┐   ┌──────────────────────┐
          │ PostgreSQL │◄──┤ reminder-sender      │  CronJob, every minute
          │  (PVC)     │   └──────────────────────┘
          └────────────┘
```

## Project Structure

```text
life-dashboard/
├── backend/
│   ├── models/              # SQLModel tables + request/response schemas
│   │   ├── user.py
│   │   ├── classes.py
│   │   ├── syllabus.py
│   │   ├── assignment.py
│   │   ├── reminder.py
│   │   └── note.py
│   ├── tests/               # pytest suite
│   ├── main.py              # FastAPI app and routes
│   ├── auth.py              # password hashing, JWT, current-user dependency
│   ├── database.py          # engine and session
│   ├── send_reminders.py    # run by the Kubernetes CronJob
│   ├── Dockerfile
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── pages/           # Today, Calendar, Classes, Class detail, Auth
│   │   ├── components/      # modals, toasts, reminders, notes, etc.
│   │   ├── lib/             # date helpers, assignment-list parser, UI styles
│   │   └── api.js           # API client
│   ├── nginx.conf
│   └── Dockerfile
├── k8s/
│   ├── namespace.yaml
│   ├── postgres.yaml
│   ├── api.yaml
│   ├── frontend.yaml
│   ├── reminder-sender.yaml
│   └── ingress.yaml
├── docker-compose.yml
└── README.md
```

## API Endpoints

Interactive docs: `https://study.local/api/docs`, or `http://127.0.0.1:8000/docs` when running locally. All endpoints except health and auth require a bearer token.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/healthz` | Liveness check |
| GET | `/readyz` | Readiness check |
| POST | `/auth/signup` | Create an account |
| POST | `/auth/login` | Log in and get a JWT |
| GET | `/auth/me` | Current user |
| GET / POST | `/classes` | List / create classes |
| GET / PATCH / DELETE | `/classes/{class_id}` | Get / update / delete a class |
| GET / POST | `/classes/{class_id}/syllabus` | List / upload syllabi (PDF) |
| GET | `/syllabus/{syllabus_id}/download` | Download a syllabus |
| DELETE | `/syllabus/{syllabus_id}` | Delete a syllabus |
| GET / POST | `/classes/{class_id}/assignments` | List / create assignments for a class |
| GET | `/assignments?start=&end=` | All assignments, optionally within a date range (calendar) |
| GET | `/assignments/upcoming` | Upcoming assignments |
| GET / PATCH / DELETE | `/assignments/{assignment_id}` | Get / update / delete an assignment |
| PATCH | `/assignments/{assignment_id}/complete` | Mark complete |
| PATCH | `/assignments/{assignment_id}/incomplete` | Mark incomplete |
| GET / POST | `/assignments/{assignment_id}/reminders` | List / add reminders |
| DELETE | `/reminders/{reminder_id}` | Delete a reminder |
| GET | `/reminders/sent` | Recently sent reminders (used for pop-ups) |
| GET / POST | `/assignments/{assignment_id}/notes` | List / add notes |
| PATCH / DELETE | `/notes/{note_id}` | Edit / delete a note |

## Running Locally

### Option 1: Docker Compose (backend + Postgres)

Create a `.env` file in the project root. It's ignored by git, so never commit it.

```env
POSTGRES_USER=your_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=study_companion
JWT_SECRET=a_long_random_string
```

```bash
docker compose up --build
```

API docs: `http://127.0.0.1:8000/docs`

### Option 2: Backend only (SQLite)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

### Frontend dev server

```bash
cd frontend
npm install
npm run dev
```

## Deploying to Kubernetes (minikube)

```bash
minikube start
minikube addons enable ingress

# Build images and load them into minikube
docker build -t study-companion-api:v7 ./backend
docker build -t study-companion-frontend:v10 ./frontend
minikube image load study-companion-api:v7
minikube image load study-companion-frontend:v10

kubectl apply -f k8s/namespace.yaml

# Secrets are created from the command line and are never stored in git
kubectl -n study-companion create secret generic postgres-credentials \
  --from-literal=POSTGRES_USER=your_user \
  --from-literal=POSTGRES_PASSWORD=your_password \
  --from-literal=POSTGRES_DB=study_companion
kubectl -n study-companion create secret generic auth-secret \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)"

# Local TLS certificate for study.local
mkcert study.local
kubectl -n study-companion create secret tls study-local-tls \
  --cert=study.local.pem --key=study.local-key.pem

kubectl apply -f k8s/
```

Add `127.0.0.1 study.local` to `/etc/hosts`, run `minikube tunnel` in a separate terminal, then open **https://study.local**.

### Reliability features
- Liveness and readiness probes on the API and frontend
- CPU and memory requests and limits on all workloads
- 2 frontend replicas behind a Service
- Containers run as non-root (unprivileged nginx for the frontend)
- Postgres data stored on a PersistentVolumeClaim
- HTTP is redirected to HTTPS at the Ingress

## Testing

```bash
# Backend: 93 tests
cd backend
pip install -r requirements-dev.txt
pytest

# Frontend: 41 tests for the assignment-list parser
cd frontend
npm test
```

## Roadmap

### Done
- [x] Classes CRUD with error handling
- [x] Assignments, reminders, notes and syllabus uploads
- [x] PostgreSQL with Docker Compose
- [x] Authentication and per-user data
- [x] Backend containerized; Kubernetes deployment with Ingress and TLS
- [x] Reminder CronJob
- [x] React + Tailwind frontend: Today page, calendar, classes, light/dark mode
- [x] Paste-a-list import, drag-to-reschedule, undo
- [x] Automated backend and frontend tests

### Next: CI/CD and database
- [ ] Database migrations with Alembic (including `ON DELETE CASCADE` for user → classes)
- [ ] Read `JWT_SECRET` from `.env` in Docker Compose
- [ ] GitHub Actions: run lint, pytest, Vitest and builds on every pull request
- [ ] Push images to GitHub Container Registry, tagged by commit SHA
- [ ] End-to-end browser tests with Playwright in CI

### Reliability and security
- [ ] Automated Postgres backups (`pg_dump` CronJob) and a tested restore
- [ ] Readiness probe that checks the database connection
- [ ] Metrics and dashboards (Prometheus + Grafana), alert on reminder CronJob failures
- [ ] Encrypted secrets in git (Sealed Secrets)
- [ ] NetworkPolicy limiting database access to the API
- [ ] Rate limiting on login

### Features
- [ ] AI syllabus extraction: upload a PDF and auto-create assignments
- [ ] Touch support for drag-to-reschedule
- [ ] Recurring assignments
- [ ] Email or push reminders
- [ ] Cloud deployment

---

**Status:** Active development. Study Companion is working end to end on Kubernetes.

**Current focus:** CI/CD with GitHub Actions, database migrations, and reliability.
