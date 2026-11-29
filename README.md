# Life Dashboard

A personal productivity and organization platform designed to bring different aspects of everyday life into one place. Life Dashboard is being developed as a full-stack application with a FastAPI backend, SQLModel database integration, and plans for AI-powered productivity features.

## Project Overview

The goal of Life Dashboard is to create a centralized platform where users can organize and manage their everyday responsibilities.

The application will eventually support:

- **Class Management:** Organize college courses, professors, and class information.
- **Task Management:** Create, update, and track assignments and personal tasks.
- **Productivity Tracking:** Monitor completed tasks, deadlines, and progress.
- **AI Integration:** Explore AI-powered features to assist with studying, organization, and productivity.
- **Dashboard:** Provide a centralized view of important information and upcoming responsibilities.

This project is also an opportunity to develop practical experience in backend development, database management, API design, full-stack development, and cloud deployment.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend programming language |
| FastAPI | REST API development |
| SQLModel | Database models and ORM |
| SQLite | Initial relational database |
| Git & GitHub | Version control and project management |
| React | Planned frontend |
| Tailwind CSS | Planned frontend styling |

## Current Project Structure

```text
life-dashboard/
│
├── backend/
│   ├── models/
│   │   ├── __init__.py
│   │   └── classes.py
│   │
│   ├── main.py
│   ├── database.py
│   └── study_companion.db
│
├── .gitignore
└── README.md
```

*Note: The database filename and exact folder structure should be adjusted to match the actual project files.*

## Backend Development

The initial development phase focuses on establishing the backend and creating a functional REST API.

### Completed / Started

- [x] Initialize FastAPI application.
- [x] Configure SQLModel.
- [x] Configure SQLite database connection.
- [x] Create the `Classes` database model.
- [x] Configure automatic database table creation.
- [x] Create a root API endpoint.
- [x] Create a POST endpoint for adding classes.
- [x] Create a GET endpoint for retrieving classes.
- [ ] Complete and test GET endpoint for retrieving a class by ID.

### API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Verify that the API is running. |
| GET | `/classes` | Retrieve all classes. |
| GET | `/classes/{class_id}` | Retrieve a specific class by ID. |
| POST | `/class/` | Create a new class. |

API documentation is available through FastAPI Swagger UI at:

```text
http://127.0.0.1:8000/docs
```

## Development Roadmap

### Phase 1: Complete Backend CRUD Operations

- [ ] Finish GET by ID functionality.
- [ ] Implement PUT endpoint to update classes.
- [ ] Implement DELETE endpoint to remove classes.
- [ ] Add error handling for missing records.
- [ ] Test API endpoints and database operations.

### Phase 2: Expand Database Models

Introduce additional models to support the dashboard.

Potential models:

- [ ] Tasks
- [ ] Assignments
- [ ] Categories
- [ ] Notes
- [ ] Events and deadlines

Establish relationships between models where appropriate.

### Phase 3: Frontend Development

Build a responsive dashboard using React and Tailwind CSS.

Planned features:

- [ ] Dashboard overview.
- [ ] Class management interface.
- [ ] Task creation and management.
- [ ] Assignment and deadline tracking.
- [ ] Progress and productivity summaries.

### Phase 4: AI Integration

Explore integrating an AI assistant to make the dashboard more useful.

Potential features:

- [ ] AI-powered task organization.
- [ ] Natural language task creation.
- [ ] Study assistance.
- [ ] Productivity recommendations.
- [ ] AI-generated summaries.

### Phase 5: Deployment and Infrastructure

Move the application toward a production-ready deployment.

- [ ] Containerize the backend using Docker.
- [ ] Configure PostgreSQL.
- [ ] Create CI/CD pipelines using GitHub Actions.
- [ ] Deploy the application to a cloud environment.
- [ ] Explore Kubernetes deployment.
- [ ] Implement authentication and authorization.
- [ ] Add automated testing and monitoring.

## Running the Backend Locally

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/life-dashboard.git
cd life-dashboard
```

Navigate to the backend:

```bash
cd backend
```

Create and activate a virtual environment:

```bash
python3 -m venv venv
source venv/bin/activate
```

Install project dependencies (once `requirements.txt` is created):

```bash
pip install -r requirements.txt
```

Start the FastAPI development server:

```bash
uvicorn main:app --reload
```

Visit the API documentation:

```text
http://127.0.0.1:8000/docs
```

## Project Goals

The long-term goal is to build more than a basic CRUD application. Life Dashboard is intended to become a full-stack productivity platform that combines backend engineering, database design, frontend development, AI integration, and cloud-native technologies.

Development will prioritize building a working foundation first, then gradually introducing more advanced features and infrastructure.

---

**Status:** Active Development

**Primary Focus:** Backend API Development and Database Integration
