DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "Event") THEN
        RAISE EXCEPTION 'Cannot make Event.organizerId required while events exist. Assign existing events to organizers before applying this migration.';
    END IF;
END $$;

ALTER TYPE "Role" RENAME VALUE 'USER' TO 'ATTENDEE';
ALTER TYPE "Role" ADD VALUE 'ORGANIZER';

CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "User"
    ALTER COLUMN "role" SET DEFAULT 'ATTENDEE';

CREATE TABLE "Organizer" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "organizationName" TEXT NOT NULL,
    "phone" TEXT,
    "description" TEXT,
    "website" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Organizer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Event" ADD COLUMN "organizerId" UUID NOT NULL;

CREATE UNIQUE INDEX "Organizer_userId_key" ON "Organizer"("userId");
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Event_organizerId_idx" ON "Event"("organizerId");

ALTER TABLE "Organizer"
    ADD CONSTRAINT "Organizer_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session"
    ADD CONSTRAINT "Session_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Event"
    ADD CONSTRAINT "Event_organizerId_fkey"
    FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
