# Evendra API

A REST API for event management and booking, with **AI-powered event recommendations**. Organizers publish events, attendees book them, and each authenticated user can get a ranked list of upcoming events matched to their interests, bookings, and activity using semantic embeddings from Google Gemini.

Built with Node.js, TypeScript, Express 5, PostgreSQL, and Prisma.

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Database](#database)
- [API Reference](#api-reference)
- [AI Event Recommendations](#ai-event-recommendations)
- [Responses and Errors](#responses-and-errors)
- [Testing](#testing)
- [Performance](#performance)
- [Project Structure](#project-structure)

## Features

**Event platform**

- Create, read, update, and delete users and events
- Book events and list bookings by user or event
- Organizer profiles with admin verification
- Cookie-backed, revocable sessions
- Zod request validation, `bcryptjs` password hashing, and paginated list endpoints

**AI recommendations**

- Personalized ranking of upcoming events by semantic similarity
- Similar-event discovery
- Signals from interests, bookings, saves, views, and recommendation clicks
- Cold-start and provider-outage fallbacks
- Non-blocking embedding generation, so event and booking flows do not depend on the AI provider

## Tech Stack

| Area | Technology |
| --- | --- |
| Runtime and language | Node.js, TypeScript |
| Web framework | Express 5 |
| Database | PostgreSQL |
| ORM | Prisma 7 with the PostgreSQL driver adapter |
| Validation | Zod |
| Security | `bcryptjs`, `express-rate-limit` |
| AI | Google Gemini API (`gemini-embedding-001`) via `@google/genai` |
| Logging | Pino with secret redaction |

## Architecture

```mermaid
flowchart LR
    Client["Client"] -->|Cookie auth + JSON| API["Express API"]
    API --> Mod["Auth, Users, Organizers, Admins, Events, Bookings"]
    API --> Rec["Recommendation service"]
    Mod --> DB[("PostgreSQL")]
    Rec --> Cache["In-memory TTL cache"]
    Rec --> Sim["Cosine similarity"]
    Rec --> DB
    Mod -->|Async embedding jobs| Emb["Embedding service"]
    Rec --> Emb
    Emb --> AI["AIProvider interface"]
    AI --> Gemini["Gemini API"]
    Emb --> DB
```

### Request lifecycle

1. `src/server.ts` starts the Express app on `PORT`.
2. `src/app.ts` configures credentialed CORS, cookie parsing, JSON parsing, and module routes.
3. Middleware handles authorization and Zod validation on the routes that require them.
4. Controllers call services and shape the HTTP response.
5. Services enforce business rules and read or write data through Prisma.
6. Unmatched routes go to the not-found middleware, and errors go to the central error handler.

## Getting Started

### Prerequisites

- Node.js and npm
- A running PostgreSQL database
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### Installation

```bash
npm install
cp .env.example .env   # then fill in your values
npx prisma validate
npx prisma migrate dev
npx prisma generate
npm run dev
```

The API is served at `http://localhost:PORT`.

> **Note:** The organizer migration requires any existing events to be assigned to organizer profiles before it can be applied.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the API in development |
| `npm run build` | Compile TypeScript into `dist/` |
| `npm start` | Run the compiled server |
| `npm test` | Run the automated tests |

For production, apply migrations with `npx prisma migrate deploy`.

## Configuration

```dotenv
PORT=PORT_NUMBER
CONNECTION_STRING=""
CLIENT_URL=""

DEFAULT_ADMIN_NAME=""
DEFAULT_ADMIN_EMAIL=""
DEFAULT_ADMIN_PASSWORD=""

GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
GEMINI_TIMEOUT_MS=10000
```

| Variable | Description |
| --- | --- |
| `PORT` | HTTP server port |
| `CONNECTION_STRING` | PostgreSQL connection used by the Prisma adapter |
| `CLIENT_URL` | Optional browser origin allowed to make credentialed CORS requests |
| `DEFAULT_ADMIN_*` | Used on startup to create an admin if none exists |
| `GEMINI_API_KEY` | Gemini API key (server-side only) |
| `GEMINI_EMBEDDING_MODEL` | Embedding model name |
| `GEMINI_EMBEDDING_DIMENSIONS` | Vector size |
| `GEMINI_TIMEOUT_MS` | Gemini request timeout in milliseconds |

> **Security:** Never commit `.env`. Confirm it is listed in `.gitignore`. Keep the admin credentials private, and change or remove them after bootstrapping.

## Database

User, organizer, and event IDs are UUIDs. Session IDs are CUID strings.

```text
User 1 ─── 0..1 Organizer 1 ─── * Event
User 1 ─── * Session
User 1 ─── * Booking * ─── 1 Event
User 1 ─── * RecommendationActivity * ─── 1 Event
```

| Model | Key fields | Rules |
| --- | --- | --- |
| `User` | `name`, `email`, `password`, `role`, `isActive`, `interests`, timestamps | Unique email; password is hashed; role defaults to `ATTENDEE` |
| `Organizer` | Organization name, phone, description, website, verification status | One optional profile per user |
| `Session` | Token hash, user ID, expiry, creation time | Only a SHA-256 hash of the token is stored |
| `Event` | `title`, `description`, `location`, `date`, `organizerId`, `category`, `capacity`, `status`, `isActive`, timestamps | Unique on `title` + `date` + `location` |
| `Booking` | `userId`, `eventId`, timestamps | A user can book an event only once |
| `RecommendationActivity` | User, event, activity type | Cascades on user or event deletion |

**Enums**

- `Role`: `ATTENDEE`, `ORGANIZER`, `ADMIN`
- Organizer verification: `PENDING`, `APPROVED`, `REJECTED`
- `EventStatus`: `DRAFT`, `PUBLISHED`, `CANCELLED` (default `PUBLISHED`)
- `EmbeddingStatus`: `PENDING`, `READY`, `FAILED`, `SKIPPED`
- `ActivityType`: `VIEW`, `SAVE`, `BOOK`, `RECOMMENDATION_CLICK`

**Deletion rules:** Deleting a user cascades to their sessions and organizer profile. Users and events cannot be deleted while bookings reference them.

**AI-related fields** (migration `20261224145740_add_ai_recommendations`):

- `Event`: `embedding`, `embeddingUpdatedAt`, `embeddingStatus`, `embeddingRetries`, `embeddingLastError`; `category` defaults to `"General"` and `capacity` is optional
- `User`: `recommendationEmbedding`, `recommendationEmbeddingUpdatedAt`, `recommendationEmbeddingStatus`
- Indexes on `Event(status, isActive, date)`, `category`, and `embeddingStatus`, plus composite indexes on activities

Embedding vectors and `embeddingLastError` are never returned in public API responses.

## API Reference

All routes are under `/api` and use JSON.

### Authentication

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register an attendee |
| `POST` | `/api/auth/organizers/register` | Register an organizer and profile |
| `POST` | `/api/auth/login` | Log in as an attendee or organizer |
| `POST` | `/api/auth/logout` | Revoke the session and clear the cookie |

Login sets a seven-day HttpOnly `session` cookie. In production it is `Secure` with `SameSite=Lax`. The token is not returned in the response body. Cross-origin browser clients must send credentials, and `CLIENT_URL` must match their origin exactly.

### Organizers and Admins

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/organizers/me` | Organizer | Get own profile |
| `PATCH` | `/api/organizers/me` | Organizer | Update own profile |
| `GET` | `/api/organizers/:id` | Public | Get a public profile |
| `GET` | `/api/organizers/:id/events` | Public | List an organizer's events |
| `PATCH` | `/api/admins/organizers/:id/verification` | Admin | Approve or reject an organizer |

Public profiles exclude private account fields. Organizers cannot edit their own verification status. The admin endpoint accepts `{"verificationStatus":"APPROVED"}` or `{"verificationStatus":"REJECTED"}`.

### Users

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/users` | List users |
| `GET` | `/api/users/:id` | Get a user |
| `PUT` | `/api/users/:id` | Update name or active status |
| `DELETE` | `/api/users/:id` | Delete a user (`409` if bookings exist) |

```json
{
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "password": "secure-password"
}
```

`name` is 3–100 characters, `email` must be valid, and `password` is at least 8 characters. Update requests accept optional `name` and `isActive`. Responses omit the password and role.

### Events

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/events` | List events |
| `GET` | `/api/events/:id` | Get an event |
| `POST` | `/api/events` | Create an event (approved organizers only) |
| `PUT` | `/api/events/:id` | Update an event |
| `DELETE` | `/api/events/:id` | Delete an event (`409` if bookings exist) |

```json
{
  "title": "Community Meetup",
  "description": "An evening for local developers to meet.",
  "date": "2027-01-20T18:00:00.000Z",
  "location": "Cairo"
}
```

`title` and `location` are 3–100 characters, `description` is 10–500 characters, and `date` must be a parseable date string. All fields are optional on update.

### Bookings

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/bookings` | List bookings |
| `GET` | `/api/bookings/:id` | Get a booking |
| `GET` | `/api/bookings/user/:userId` | List a user's bookings with event details |
| `GET` | `/api/bookings/event/:eventId` | List an event's bookings with user details |
| `POST` | `/api/bookings` | Create a booking |
| `PUT` | `/api/bookings/:id` | Change the user or event |
| `DELETE` | `/api/bookings/:id` | Delete a booking |

```json
{
  "userId": "b7b9d1c8-8923-4f0e-a65c-7b6c23e56aa1",
  "eventId": "286e2540-8ddb-4efb-9f4b-3a242eb25611"
}
```

Both IDs must be UUIDs of existing records. Updates accept either or both. Creation runs the existence checks, duplicate check, and insert in a single transaction.

### Recommendations

All endpoints require an authenticated session.

| Method | Endpoint | Rate limit | Description |
| --- | --- | --- | --- |
| `GET` | `/api/recommendations/me?limit=10` | 60 / min | Personalized recommendations (`limit` 1–50) |
| `GET` | `/api/recommendations/interests` | 60 / min | Get interests and available categories |
| `PUT` | `/api/recommendations/interests` | 60 / min | Update interests and refresh the embedding asynchronously |
| `POST` | `/api/recommendations/refresh` | 10 / 15 min | Refresh the preference embedding synchronously |
| `GET` | `/api/recommendations/similar/:eventId?limit=10` | 60 / min | Similar upcoming events |
| `POST` | `/api/recommendations/activities` | 60 / min | Record `VIEW`, `SAVE`, or `RECOMMENDATION_CLICK` |
| `POST` | `/api/recommendations/events/retry-embeddings?limit=20` | 5 / 15 min | Retry pending or failed embeddings (admin only) |

### Pagination

List endpoints accept `pageSize` (default `6`) and `pageNumber` (default `1`). Results are ordered by `createdAt`, newest first.

```http
GET /api/events?pageSize=10&pageNumber=2
```

## AI Event Recommendations

### How it works

1. **Event embedding:** Creating or updating an event's title, description, category, location, status, or active flag schedules an asynchronous embedding job. Cancelled or inactive events are marked `SKIPPED`.
2. **User profile:** Interests and activity are combined into one weighted text profile and embedded. It is regenerated when preferences or activity change, or on manual refresh.
3. **Ranking:** On a cache miss, eligible events are compared with the user's embedding by cosine similarity. Results include a rule-based explanation and are cached.

An event is eligible if it is `PUBLISHED`, active, in the future, below capacity, and not already booked by the user.

### Embeddings

Text is converted into 768-dimensional vectors, where similar meanings lie close together.

- Events use the `RETRIEVAL_DOCUMENT` task type (title, description, category, location).
- User profiles use `RETRIEVAL_QUERY`, with these signal weights:

| Signal | Weight |
| --- | --- |
| Explicit interests | Highest |
| Recently booked events and categories | High |
| Saved events | Medium |
| Recently viewed or clicked events | Low |

### Cosine similarity

$$\text{Similarity}(A, B) = \frac{A \cdot B}{\|A\| \times \|B\|}$$

A score of `1.0` means identical direction, `0.0` unrelated, and `-1.0` opposite. Missing, mismatched, non-finite, or zero-magnitude vectors are skipped.

### Strategies and fallbacks

| User situation | Strategy |
| --- | --- |
| Embedding available from interests and history | `personalized`: cosine similarity ranking |
| New user with interests, no history or embedding | `interest_fallback`: match interests to event categories, titles, and descriptions |
| No interests or history, or embeddings unavailable | `popular_fallback`: booking count, then recency |

### Failure handling

- Quota errors, timeouts, authentication errors, and invalid vectors map to typed `AIProviderError` subclasses.
- Transient errors are retried up to 2 times with exponential backoff.
- Event and booking operations still succeed if Gemini is unavailable. Failed event embeddings are marked `FAILED` and can be retried by an admin.

### Examples

```http
PUT /api/recommendations/interests
Content-Type: application/json
Cookie: session=<session-cookie>

{
  "interests": ["Technology", "Artificial Intelligence", "Programming"]
}
```

```json
{
  "success": true,
  "message": "Interests updated successfully",
  "data": {
    "interests": ["Technology", "Artificial Intelligence", "Programming"],
    "availableInterests": [
      "Technology", "Programming", "Artificial Intelligence",
      "Business", "Entrepreneurship", "Marketing",
      "Design", "Science", "Education"
    ],
    "embeddingStatus": "PENDING",
    "embeddingUpdatedAt": null
  }
}
```

```http
GET /api/recommendations/me?limit=10
Cookie: session=<session-cookie>
```

```json
{
  "success": true,
  "strategy": "personalized",
  "data": [
    {
      "eventId": "event-123",
      "title": "AI and Machine Learning Workshop",
      "description": "Learn machine learning and neural networks.",
      "category": "Technology",
      "location": "Alexandria",
      "date": "2027-01-20T18:00:00.000Z",
      "capacity": 100,
      "availableSpots": 42,
      "similarity": 0.94,
      "reason": "Matches your interest in Artificial Intelligence"
    }
  ]
}
```

## Responses and Errors

Successful responses generally contain `success: true` and `data`, sometimes with a `message`.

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

Validation errors return an `errors` array. Application errors return `success: false` and a `message`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid input or duplicate record |
| `401` | Missing or invalid session |
| `403` | Insufficient role permissions |
| `404` | Record not found |
| `409` | Deletion blocked by existing bookings |
| `429` | Rate limit exceeded |
| `500` | Unexpected server error |

## Testing

```bash
npm test
npm run build
```

Tests use mocked Gemini responses and consume no API quota.

| Area | Coverage |
| --- | --- |
| Gemini provider | Success, caching, invalid responses, dimensions, quota, retries, timeouts |
| Similarity | Math, edge cases, ranking, missing or invalid vectors |
| Recommendation service | Text builders, change detection, ranking, exclusions, cold start, fallbacks |
| Recommendation routes | Authentication, roles, validation, response shapes, no vector exposure |

## Performance

- Reading recommendations uses stored embeddings and does not call Gemini.
- Identical embedding requests are cached for 10 minutes (up to 500 entries).
- Per-user results are cached for 5 minutes (up to 1,000 entries), with invalidation on interest updates, refreshes, saves, bookings, and event changes.
- Rate limits protect the Gemini free-tier quota.
- A composite index on `Event(status, isActive, date)` supports upcoming-event queries.

## Project Structure

```text
prisma/
  migrations/          Migration history
  schema.prisma        Data models
src/
  config/              Environment and Prisma client
  middlewares/         Authorization, validation, error handling
  modules/
    admins/            Admin bootstrap and organizer verification
    auth/              Registration, login, logout, sessions
    bookings/          Bookings
    events/            Events
    organizers/        Organizer profiles
    recommendations/   Ranking, similarity, cache, repository
    users/             Users
  seeders/             Idempotent startup seeders
  services/ai/         AI provider interface and Gemini implementation
  utils/               Errors, session helpers, logger
  app.ts               Middleware and route registration
  server.ts            Server entry point
```
