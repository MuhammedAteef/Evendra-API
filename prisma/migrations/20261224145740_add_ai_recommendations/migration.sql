-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmbeddingStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('VIEW', 'SAVE', 'BOOK', 'RECOMMENDATION_CLICK');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "capacity" INTEGER,
ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'General',
ADD COLUMN     "embedding" JSONB,
ADD COLUMN     "embeddingLastError" TEXT,
ADD COLUMN     "embeddingRetries" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "embeddingStatus" "EmbeddingStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "embeddingUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "status" "EventStatus" NOT NULL DEFAULT 'PUBLISHED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "recommendationEmbedding" JSONB,
ADD COLUMN     "recommendationEmbeddingStatus" "EmbeddingStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "recommendationEmbeddingUpdatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RecommendationActivity" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "activityType" "ActivityType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecommendationActivity_userId_createdAt_idx" ON "RecommendationActivity"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "RecommendationActivity_eventId_activityType_idx" ON "RecommendationActivity"("eventId", "activityType");

-- CreateIndex
CREATE INDEX "RecommendationActivity_userId_eventId_activityType_idx" ON "RecommendationActivity"("userId", "eventId", "activityType");

-- CreateIndex
CREATE INDEX "Event_status_isActive_date_idx" ON "Event"("status", "isActive", "date");

-- CreateIndex
CREATE INDEX "Event_category_idx" ON "Event"("category");

-- CreateIndex
CREATE INDEX "Event_embeddingStatus_idx" ON "Event"("embeddingStatus");

-- AddForeignKey
ALTER TABLE "RecommendationActivity" ADD CONSTRAINT "RecommendationActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationActivity" ADD CONSTRAINT "RecommendationActivity_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
