# 🏥 MediFlow — Clinical Appointment & Patient Flow Management System

A real-time patient queue and appointment management system for clinics and hospitals. MediFlow streamlines appointment booking, live token queues, doctor workflows, and patient flow using event-driven architecture powered by Kafka and Redis.

Think of the hospital display screens showing:

> Now Serving: Token T-042 — Room 3

MediFlow manages the entire lifecycle behind that experience.

---

## ✨ Why MediFlow?

Hospital queues are chaotic, inefficient, and frustrating for both patients and staff.

MediFlow solves this using:

- Real-time token queues with emergency priority
- Event-driven architecture with Kafka
- Instant updates using Redis + WebSockets
- Analytics on wait times, doctor load, and peak hours
- Smart scheduling and slot conflict prevention
- Role-based access control (RBAC) for secure operations
- Complete clinical workflow: consultations, prescriptions, patient history

---

## 🧱 Tech Stack

### Frontend (separate client, not in this repository)

- Next.js 16
- TypeScript
- Tailwind CSS v4
- shadcn/ui (new-york style)
- Lucide React Icons
- Socket.io Client

### Backend

- Node.js
- NestJS v11
- Prisma ORM
- PostgreSQL
- JWT Authentication + RBAC

### Infrastructure

- Apache Kafka (kafkajs)
- Redis (ioredis)
- WebSockets (Socket.io)

---

## 📁 Project Structure

```
server/src/
├── main.ts                    # Bootstrap: CORS, Swagger, Pipes, Filters
├── app.module.ts              # Wires all feature and infrastructure modules
│
├── common/                    # Enterprise infrastructure
│   ├── validators/            # 6 custom validators
│   ├── filters/               # Global exception filter
│   ├── interceptors/          # Logging, Audit, Response
│   └── dto/                   # Pagination DTO
│
├── prisma/                    # Database service (global)
├── kafka/                     # Event producer/consumer
├── redis/                     # Queue state, caching
├── gateway/                   # WebSocket real-time updates
│
├── auth/                      # JWT + RBAC (roles guard)
├── departments/               # Department CRUD
├── rooms/                     # Room CRUD
├── users/                     # Staff profiles, availability, slot generation
├── patients/                  # Registration, search, history
├── appointments/              # Booking with conflict detection
├── tokens/                    # Live queue lifecycle
│
├── consultations/             # Diagnosis, vitals, follow-up
├── prescriptions/             # Medicine management
├── analytics/                 # Wait times, load, peak hours
├── notifications/             # User alerts
├── audit/                     # Audit trail (admin)
└── health/                    # System health checks
```

---

## 🧩 Core Features

### Appointment Booking
- Patients book appointments online (`POST /api/public/otp`, then `POST /api/public/appointments` with the code)
- Slot generation using doctor availability schedules
- Automatic conflict detection (3 overlap scenarios)
- Kafka event: `appointment.booked`, `appointment.cancelled`
- Redis slot cache with auto-invalidation

### Live Token Queue
- Walk-in patients receive tokens (T‑001, T‑002, etc.)
- Emergency patients prioritized to top of queue
- Redis stores live queue state
- Full lifecycle: Issue → Call → Complete / Skip
- Kafka events for every state transition
- Real-time display updates via WebSocket

### Doctor Dashboard
- View patient queue
- Call next patient
- Complete or skip consultation
- Create consultation notes with vitals
- Write prescriptions
- Track average consultation time

### Reception Dashboard
- Register walk-in patients
- Assign tokens with emergency flag
- Monitor queues across doctors
- Manage appointments

### Admin Dashboard
- Manage doctors, departments, rooms
- View analytics: wait times, doctor load, peak hours
- Daily reports with comprehensive metrics
- Audit trail: track all user actions
- System health monitoring

### Clinical Workflow
- **Consultations**: diagnosis, symptoms, vitals (BP, pulse, temp, SpO2), follow-up dates
- **Prescriptions**: medicine, dosage, frequency, duration, instructions
- **Patient History**: full consultation and prescription history with pagination

---

## 🔐 RBAC (Role-Based Access Control)

| Resource | Public | Receptionist | Doctor | Admin |
|---|---|---|---|---|
| View departments, doctors (public list: `/api/public/doctors`) | ✅ | ✅ | ✅ | ✅ |
| Book appointment | ✅ | ✅ | ✅ | ✅ |
| Register patient | ❌ | ✅ | ❌ | ✅ |
| Issue token | ❌ | ✅ | ❌ | ✅ |
| Call/Complete token | ❌ | ❌ | ✅ | ✅ |
| Create consultation | ❌ | ❌ | ✅ (own) | ✅ |
| View consultations/prescriptions | ❌ | ❌ | ✅ | ✅ |
| Create department/room | ❌ | ❌ | ❌ | ✅ |
| View audit logs | ❌ | ❌ | ❌ | ✅ |
| View analytics | ❌ | ❌ | ✅ | ✅ |

---

## ✅ Request Validation

| Validator | Rule |
|---|---|
| `IsStrongPassword` | 8+ chars, 1 uppercase, 1 lowercase, 1 number, 1 symbol |
| `IsPhoneNumber` | E.164 international format |
| `IsTimeFormat` | HH:mm (00:00 – 23:59) |
| `IsDateFormat` | YYYY-MM-DD with real date check |
| `IsFutureDate` | Must not be in the past |
| `IsValidName` | 2-100 chars, letters/spaces/dots/hyphens |

DTOs apply UUID, email, length and trim/lowercase rules to the fields that need them.

---

## 📡 Kafka Topics

- `appointment.booked`
- `appointment.cancelled`
- `token.issued`
- `token.called`
- `token.completed`
- `token.skipped`
- `emergency.flagged`

---

## ⚡ Redis Keys

- `queue:user:{userId}:{date}` — live token queue
- `user:{userId}:serving` — currently serving token
- `user:{userId}:avg_time` — average consultation time
- `slot:user:{userId}:{date}` — cached available slots

---

## 🏗️ Enterprise Features

- **Standardized Responses**: `{ success, data, timestamp }` for all endpoints
- **Global Error Handling**: `{ success, statusCode, error, message, path, method }`
- **Rate Limiting**: 100 requests per 60 seconds per IP
- **Audit Trail**: all state-changing operations auto-logged with user, action, entity, metadata
- **Pagination**: `?page=1&limit=20&sortBy=createdAt&sortOrder=desc` on all list endpoints
- **Health Checks**: `GET /api/health` with DB and Redis latency
- **Soft Deletes**: Department, Room, User, Patient support `isDeleted` / `deletedAt`
- **Request Logging**: method, URL, status, duration, user, IP

---

## 📊 Analytics Endpoints

- `GET /api/analytics/wait-times` — avg/min/max wait and consultation times
- `GET /api/analytics/user-load` — patients per doctor with completion stats
- `GET /api/analytics/peak-hours` — hourly distribution with peak detection
- `GET /api/analytics/daily-report` — comprehensive daily summary

---

## 🗄️ Database Models (11)

| Model | Purpose |
|---|---|
| `Department` | Hospital departments (Cardiology, Neurology...) |
| `Room` | Rooms assigned to departments |
| `User` | Staff accounts (doctors, receptionists, admins) |
| `UserAvailability` | Weekly availability (day, start/end time, slot duration) |
| `Patient` | Patient demographics and contact info |
| `Appointment` | Scheduled appointments with conflict detection |
| `Token` | Walk-in queue tokens with lifecycle tracking |
| `Consultation` | Clinical notes, diagnosis, vitals, follow-up |
| `Prescription` | Medicines linked to consultations |
| `AuditLog` | Immutable audit trail |
| `Notification` | User alerts and reminders |

---

## 📊 Resume Value

Demonstrates:

- Distributed systems with Kafka
- Event-driven architecture
- Real-time WebSocket communication
- Enterprise-grade RBAC and audit trails
- Advanced scheduling with conflict detection
- Redis caching and live queue management
- Clinical data modeling (consultations, prescriptions)
- Scalable NestJS modular architecture
- Comprehensive analytics and reporting

---

## 🚀 Getting Started

```bash
# Set DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD, REDIS_HOST, REDIS_PORT, KAFKA_BROKER in .env
# Optional: CLINIC_TIMEZONE (default Asia/Kolkata), SMS_WEBHOOK_URL (receives {phone, message}; required in production)
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
# Tests (needs an empty PostgreSQL database and Redis): TEST_DATABASE_URL=... npm run test:flows
# API docs: http://localhost:3001/api/docs
```

---

## 👨‍💻 Author

Jaiganesh Tumkar\
SDE | Full Stack Developer
