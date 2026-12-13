# Unfazed — Therapist Practice Platform

MERN starter implementation combining:
- Public Unfazed-inspired therapy discovery website
- Therapist dashboard
- Client portal and branded therapist pages
- Express/Mongoose API with JWT authentication
- Scheduling, client CRM/intake, payments/packages, notes, chat, notifications,
  subscription entitlements and analytics foundations

## Requirements
- Node.js 18+
- MongoDB Atlas or local MongoDB
- Optional Razorpay test credentials

## Run locally
### 1. Backend
```bash
cd unfazed-backend
cp .env.example .env
# Edit MONGO_URI and JWT_SECRET
npm install
npm run dev
```
API: http://localhost:5000/api
Health: http://localhost:5000/api/health

### 2. Frontend (new terminal)
```bash
cd unfazed-frontend
cp .env.example .env
npm install
npm run dev
```
Open http://localhost:5173

## Demo flow
1. Register a therapist at `/register`.
2. Sign in and open the therapist dashboard.
3. Edit your public profile and share `/t/your-slug`.
4. Use the public therapist page to submit an appointment request.
5. Add clients, availability, notes and packages from the dashboard.

## Environment
Backend `.env`:
- `PORT=5000`
- `MONGO_URI=...`
- `JWT_SECRET=...`
- `CLIENT_URL=http://localhost:5173`
- Razorpay values are optional. Payment endpoints use a safe demo mode when keys are absent.

Frontend `.env`:
- `VITE_API_BASE_URL=http://localhost:5000/api`
- `VITE_RAZORPAY_KEY_ID=`

## Important production work
This is a complete runnable project foundation, not a certified clinical or payment product.
Before real-world use, add security review, rate limiting, audit logging, backups, encryption/key management,
verified payment webhooks, email/SMS provider credentials, consent/legal review, and professional privacy
compliance. Clinical notes are sensitive; never use demo data for real patient records.
