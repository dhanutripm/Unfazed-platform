
# Unfazed — Therapist Practice Platform

Unfazed is a MERN-stack therapist practice management platform designed to help therapists manage their professional practice through a single application.

It combines therapist profiles, appointment scheduling, client management, payments, clinical documentation, and real-time communication in one platform. Clients can discover therapists, view availability, book sessions, and communicate with their therapist.

## Features

### 1. Authentication and Therapist Profiles
- Therapist registration and login.
- Secure password hashing and JWT-based authentication.
- Forgot-password and password-reset functionality.
- Therapist profile management.
- Public therapist profiles with shareable URLs.
- Profile publishing and visibility controls.

### 2. Availability and Appointment Booking
- Weekly therapist availability.
- One-time availability overrides.
- Blocked time slots.
- Configurable session durations.
- Buffer time between appointments.
- Timezone-aware scheduling.
- Booking confirmation and double-booking prevention.
- Client-facing appointment scheduling.

### 3. Client Management
- Client records and management.
- Client intake forms.
- Consent collection.
- Secure intake links.
- Active-client management.

### 4. Payments
- Payment records and tracking.
- Manual/offline payment confirmation.
- Payment status management.
- Invoice generation.
- Platform fee calculation.
- Payment confirmation emails.
- Email retry functionality for failed notifications.

### 5. Clinical Documentation
- Private therapist notes.
- Shared notes with controlled access.
- Rich-text formatting.
- Notes history.
- Shareable note links.

### 6. Communication and Notifications
- Real-time therapist-client messaging using Socket.IO.
- Typing indicators.
- Read receipts.
- Persistent chat history.
- Chat invitation emails.
- Booking confirmation emails.
- Session reminder emails.
- Session completion and follow-up emails.
- Payment confirmation emails.
- Retry functionality for supported email notifications.

### 7. Entitlement Service
Planned module focused on centralized subscription and feature-access management.

- Centralized subscription-tier checks.
- Consistent feature-access enforcement.
- Subscription-based usage limits.
- Reusable entitlement logic across backend modules.

## Subscription Plans

| Plan | Price | Client Limit |
|---|---:|---:|
| Free | ₹0 | 5 clients |
| Basic | ₹499 | 25 clients |
| Premium | ₹999 | Unlimited clients |

Subscription-based access is managed through the platform's entitlement system.

## Technology Stack

### Frontend
- React
- Vite
- JavaScript
- Axios
- Socket.IO Client
- CSS

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcrypt
- Socket.IO
- Nodemailer

### Development and Deployment
- Git and GitHub
- npm
- Render
- MongoDB

## Project Structure

```text
unfazed-platform/
│
├── unfazed-backend/
│   ├── scripts/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── sockets/
│   ├── .env.example
│   └── package.json
│
├── unfazed-frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── assets/
│   ├── .env.example
│   └── package.json
│
├── .gitignore
├── PROJECT_FEATURES.md
└── README.md
```

## Getting Started

### Prerequisites

Install the following before running the project:

- Node.js
- npm
- MongoDB database
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/dhanutripm/Unfazed-platform.git
cd Unfazed-platform
```

### 2. Backend Setup

```bash
cd unfazed-backend
npm install
```

Create a `.env` file in the `unfazed-backend` directory using `.env.example` as a reference.

Configure the required environment variables:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
CLIENT_URL=http://localhost:5173
PUBLIC_APP_URL=http://localhost:5173
```

For email notifications, configure the SMTP settings documented in the backend environment example.

Start the backend:

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:5000
```

### 3. Frontend Setup

Open another terminal:

```bash
cd unfazed-platform/unfazed-frontend
npm install
```

Create a `.env` file using the frontend `.env.example` as a reference. Configure the backend API URL according to the frontend environment variable used by the application.

Start the frontend:

```bash
npm run dev
```

The frontend runs on:

```text
http://localhost:5173
```

## Session Reminder Automation

The backend includes a standalone session reminder runner.

Run it manually from the backend directory:

```bash
npm run reminders
```

For automated reminders in production, configure a scheduled job to execute this command periodically after deployment.

## API and Application Health

The backend exposes a health-check endpoint:

```text
GET /api/health
```

Use it to verify that the backend is running.

## Security

- Passwords are hashed before storage.
- JWT-based authentication protects secured routes.
- Environment variables are used for sensitive configuration.
- Real `.env` files and credentials must not be committed to GitHub.
- Intake links use expiring tokens.
- Private clinical notes are protected by access controls.
- Chat and other protected features require authentication and appropriate access.

## Development Workflow

The project is organized into separate development modules.

| Module | Description | Status |
|---|---|---|
| Module 1 | Foundations, authentication and therapist profiles | Completed |
| Module 2 | Availability and appointment booking | Completed |
| Module 3 | Client management, intake and consent | Completed |
| Module 4 | Payments and payment management | Completed |
| Module 5 | Clinical documentation and notes | Completed |
| Module 6 | Communication, chat and notifications | Completed |
| Module 7 | Centralized entitlement service | Planned / In Progress |

Each module is developed on its own Git branch to keep development organized.

## Deployment

The application is designed for deployment using Render.

The deployment process includes:

1. Configure backend environment variables.
2. Deploy the backend service.
3. Configure frontend environment variables.
4. Deploy the frontend.
5. Configure the session reminder scheduled job.
6. Verify application functionality after deployment.

## Future Enhancements

- Complete centralized entitlement management.
- Extend subscription-based feature access.
- Improve analytics and usage reporting.
- Further enhance platform scalability and maintainability.

## Repository

GitHub: https://github.com/dhanutripm/Unfazed-platform

---

**Unfazed — A unified platform for therapist practice management.**
