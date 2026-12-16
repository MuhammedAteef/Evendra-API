# Evendra-API

A REST API for managing users, events, and event bookings. The service is built with Node.js, TypeScript, Express, PostgreSQL, and Prisma.

## Features

- Create, read, update, and delete users and events
- Create and manage bookings between users and events
- List bookings by user or event
- Validate request bodies with Zod
- Hash user passwords before storing them
- Authenticate attendees and organizers with revocable, cookie-backed sessions
- Maintain organizer profiles and associate events with their creators
- Paginate list endpoints

## Technology

- Node.js and TypeScript
- Express 5
- PostgreSQL
- Prisma ORM with the PostgreSQL driver adapter
- Zod request validation
- `bcryptjs` password hashing

## Getting started

### Requirements

- Node.js and npm
- A running PostgreSQL database

### Install and configure

```bash
npm install
```

Copy `.env.example` to `.env`, then set the values for your environment:

```dotenv
PORT=PORT_NUMBER
CONNECTION_STRING="postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public"
CLIENT_URL="http://localhost:3000"
DEFAULT_ADMIN_NAME="Platform Admin"
DEFAULT_ADMIN_EMAIL="admin@example.com"
DEFAULT_ADMIN_PASSWORD="use-a-unique-password"
```

`CONNECTION_STRING` is used by the Prisma PostgreSQL adapter. `PORT` is the port the HTTP server listens on. `CLIENT_URL` is the optional browser client origin allowed to make credentialed CORS requests. On startup, the API checks whether an `ADMIN` user already exists. If not, it creates one using the `DEFAULT_ADMIN_*` values; Keep these credentials private and change/remove them after bootstrapping.

Apply the migrations in `prisma/migrations/` to create or update the database. The organizer migration requires existing events (if any) to be assigned to organizer profiles before it can be applied.

### Run the API

```bash
npm run dev
```

Other available scripts:

```bash
npm run build  # Compile TypeScript into dist/
npm start      # Run the compiled server
```

The API base URL is `http://localhost:PORT`.

## Database structure

The database contains `User`, `Organizer`, `Session`, `Event`, and `Booking` tables. User, organizer, and event records use UUIDs; session IDs are CUID strings.

### `User`

| Column      | Type        | Description                                                 |
| ----------- | ----------- | ----------------------------------------------------------- |
| `id`        | UUID        | Primary key, generated automatically                        |
| `name`      | String      | User's name                                                 |
| `email`     | String      | Required and unique                                         |
| `password`  | String      | Hashed password; never included in user API responses       |
| `isActive`  | Boolean     | Defaults to `true`                                          |
| `role`      | `Role` enum | `ATTENDEE`, `ORGANIZER`, or `ADMIN`; defaults to `ATTENDEE` |
| `createdAt` | DateTime    | Set when the record is created                              |
| `updatedAt` | DateTime    | Updated when the record changes                             |

### `Organizer`

An organizer profile belongs to one user and stores its organization name, optional phone, description, and website, plus a verification status (`PENDING`, `APPROVED`, or `REJECTED`). A user's organizer profile is optional and unique.

### `Event`

| Column        | Type     | Description                            |
| ------------- | -------- | -------------------------------------- |
| `id`          | UUID     | Primary key, generated automatically   |
| `title`       | String   | Event title                            |
| `description` | String   | Event description                      |
| `location`    | String   | Event location                         |
| `organizerId` | UUID     | Required foreign key to `Organizer.id` |
| `date`        | DateTime | Event date and time                    |
| `isActive`    | Boolean  | Defaults to `true`                     |
| `createdAt`   | DateTime | Set when the record is created         |
| `updatedAt`   | DateTime | Updated when the record changes        |

The combination of `title`, `date`, and `location` must be unique.

### `Session`

Sessions store a unique SHA-256 hash of the authentication token, a user UUID, an expiry time, and a creation time. The raw token is only sent in an HttpOnly cookie and is never stored in the database.

### `Booking`

| Column      | Type     | Description                          |
| ----------- | -------- | ------------------------------------ |
| `id`        | UUID     | Primary key, generated automatically |
| `userId`    | UUID     | Foreign key to `User.id`             |
| `eventId`   | UUID     | Foreign key to `Event.id`            |
| `createdAt` | DateTime | Set when the booking is created      |
| `updatedAt` | DateTime | Updated when the booking changes     |

The pair (`userId`, `eventId`) must be unique, so a user can book a given event only once.

### Relationships

```text
User 1 ─── 0..1 Organizer 1 ─── * Event
User 1 ─── * Session
User 1 ─── * Booking * ─── 1 Event
```

- One user can have many bookings; each booking belongs to one user.
- One user can have at most one organizer profile; an organizer can create many events.
- A user can have multiple sessions. Deleting a user cascades to their sessions and organizer profile.
- One event can have many bookings; each booking belongs to one event.
- `Booking` is the join table that creates a many-to-many relationship between users and events.
- The database foreign keys restrict deleting a user or event while bookings still reference it.

## API reference

All routes are under `/api`. Send and receive JSON.

### Authentication — `/api/auth`

| Method | Path                            | Description                                     |
| ------ | ------------------------------- | ----------------------------------------------- |
| `POST` | `/api/auth/register`            | Register an attendee                            |
| `POST` | `/api/auth/organizers/register` | Register an organizer and profile               |
| `POST` | `/api/auth/login`               | Log in as an attendee or organizer              |
| `POST` | `/api/auth/logout`              | Revoke the current session and clear its cookie |

Login sets a seven-day HttpOnly `session` cookie. In production it is Secure and uses `SameSite=Lax`. Browser clients making cross-origin requests must send credentials; configure `CLIENT_URL` to their exact origin. The session token is not returned in the response.

### Organizers — `/api/organizers`

| Method  | Path                         | Description                                |
| ------- | ---------------------------- | ------------------------------------------ |
| `GET`   | `/api/organizers/me`         | Get the authenticated organizer profile    |
| `PATCH` | `/api/organizers/me`         | Update the authenticated organizer profile |
| `GET`   | `/api/organizers/:id`        | Get a public organizer profile             |
| `GET`   | `/api/organizers/:id/events` | List an organizer's events                 |

The `/me` routes require an authenticated user with the `ORGANIZER` role. Public profiles do not expose user email or other private account fields. Verification status is not editable through profile updates.

### Admins — `/api/admins`

| Method  | Path                                      | Description                    |
| ------- | ----------------------------------------- | ------------------------------ |
| `PATCH` | `/api/admins/organizers/:id/verification` | Approve or reject an organizer |

This route requires an authenticated `ADMIN` user. Send `{"verificationStatus":"APPROVED"}` or `{"verificationStatus":"REJECTED"}`. Only approved organizers can create events.

### Pagination

List endpoints accept `pageSize` and `pageNumber` query parameters. Both default to `6` and `1`, respectively. Results are ordered newest first by `createdAt`.

Example: `GET /api/events?pageSize=10&pageNumber=2`

### Users — `/api/users`

| Method   | Path             | Description                                             |
| -------- | ---------------- | ------------------------------------------------------- |
| `GET`    | `/api/users`     | List users                                              |
| `GET`    | `/api/users/:id` | Get a user by UUID                                      |
| `POST`   | `/api/users`     | Create a user                                           |
| `PUT`    | `/api/users/:id` | Update a user's name or active status                   |
| `DELETE` | `/api/users/:id` | Delete a user; returns `409` if bookings reference them |

Create user body:

```json
{
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "password": "secure-password"
}
```

`name` must be 3–100 characters, `email` must be valid, and `password` must contain at least 8 characters. Passwords are hashed before persistence.

Update user body (all fields optional):

```json
{
  "name": "Alex Morgan",
  "isActive": true
}
```

User responses omit the password and role.

### Events — `/api/events`

| Method   | Path              | Description                                               |
| -------- | ----------------- | --------------------------------------------------------- |
| `GET`    | `/api/events`     | List events                                               |
| `GET`    | `/api/events/:id` | Get an event by UUID                                      |
| `POST`   | `/api/events`     | Create an event (authenticated, approved organizers only) |
| `PUT`    | `/api/events/:id` | Update an event                                           |
| `DELETE` | `/api/events/:id` | Delete an event; returns `409` if bookings reference it   |

Create event body:

```json
{
  "title": "Community Meetup",
  "description": "An evening for local developers to meet.",
  "date": "2026-12-20T18:00:00.000Z",
  "location": "Cairo"
}
```

`title` and `location` must be 3–100 characters; `description` must be 10–500 characters; `date` must be a parseable date string. The combination of title, date, and location must not duplicate another event.

The same fields are accepted for `PUT /api/events/:id`, all optional.

### Bookings — `/api/bookings`

| Method   | Path                           | Description                                        |
| -------- | ------------------------------ | -------------------------------------------------- |
| `GET`    | `/api/bookings`                | List bookings                                      |
| `GET`    | `/api/bookings/:id`            | Get a booking by UUID                              |
| `GET`    | `/api/bookings/user/:userId`   | List bookings for a user, including event details  |
| `GET`    | `/api/bookings/event/:eventId` | List bookings for an event, including user details |
| `POST`   | `/api/bookings`                | Create a booking                                   |
| `PUT`    | `/api/bookings/:id`            | Change the user or event on a booking              |
| `DELETE` | `/api/bookings/:id`            | Delete a booking                                   |

Create booking body:

```json
{
  "userId": "b7b9d1c8-8923-4f0e-a65c-7b6c23e56aa1",
  "eventId": "286e2540-8ddb-4efb-9f4b-3a242eb25611"
}
```

Both IDs must be UUIDs and refer to existing records. A user cannot have duplicate bookings for the same event. The update body accepts either or both of `userId` and `eventId`.

Booking creation runs the related-record checks, duplicate-booking check, and insert inside one Prisma transaction. If a check fails, the transaction is rolled back and no booking is created.

### Responses and errors

Successful responses generally use a JSON object with `success: true` and a `data` field; create/update/delete operations may also include a `message`. For example:

```json
{
  "success": true,
  "message": "Booking created successfully",
  "data": {
    "id": "booking-uuid",
    "userId": "user-uuid",
    "eventId": "event-uuid",
    "createdAt": "2026-12-15T12:00:00.000Z",
    "updatedAt": "2026-12-15T12:00:00.000Z"
  }
}
```

Validation errors return `400` with an `errors` array. Application errors return `success: false` and a `message`; common statuses include `400` for invalid input or duplicates, `401` for missing or invalid session cookies, `403` for insufficient role permissions, `404` when a requested record is not found, and `409` when a user or event cannot be deleted because bookings still reference it. Unexpected errors return `500`.

## Request workflow

1. `src/server.ts` starts the Express app using `PORT`.
2. `src/app.ts` configures credentialed CORS, cookie parsing, and JSON parsing, then registers the API modules.
3. The request is routed to the user, event, or booking module under `src/modules/`.
4. Create and update routes validate request bodies with Zod schemas. Invalid bodies return `400`.
5. Controllers call the corresponding service and shape the HTTP response.
6. Services enforce business rules (such as password hashing, UUID checks, duplicate prevention, and related-record existence) and use Prisma to read or write PostgreSQL data. Booking creation performs its existence checks, duplicate check, and insert in one transaction.
7. Unmatched routes are handled by the not-found middleware; errors are passed to the centralized error middleware.

## Project layout

```text
prisma/
  migrations/       Database migration history
  schema.prisma     Data models and relationships
src/
  config/           Environment and Prisma client setup
  middlewares/      Authorization, validation, and error handling
  modules/
    users/          User routes, controllers, services, and validation
    events/         Event routes, controllers, services, and validation
    bookings/       Booking routes, controllers, services, and validation
    auth/           Registration, login, logout, and session management
    organizers/     Organizer profile and public event routes
    admins/         Admin bootstrap and organizer verification
  seeders/          Idempotent startup seeders
  app.ts            Express middleware and route registration
  server.ts         HTTP server entry point
```
