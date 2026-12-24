import prisma from "../../config/database.js";
import type { EligibleEventCandidate } from "./recommendation.types.js";

export interface UserRecommendationContext {
    id: string;
    interests: string[];
    recommendationEmbedding: unknown;
    recommendationEmbeddingStatus: "PENDING" | "READY" | "FAILED" | "SKIPPED";
    recommendationEmbeddingUpdatedAt: Date | null;
    bookedEventIds: string[];
    bookedCategories: string[];
}

export interface TargetEventForSimilarity {
    id: string;
    title: string;
    category: string;
    status: "DRAFT" | "PUBLISHED" | "CANCELLED";
    isActive: boolean;
    embedding: unknown;
}

export interface RecommendationRepository {
    getUserContext(userId: string): Promise<UserRecommendationContext | null>;
    getUpcomingEligibleEvents(options: {
        excludeEventIds: string[];
        now: Date;
        limit?: number;
    }): Promise<EligibleEventCandidate[]>;
    getEventForSimilarity(eventId: string): Promise<TargetEventForSimilarity | null>;
    updateUserInterests(userId: string, interests: string[]): Promise<{
        interests: string[];
        recommendationEmbeddingStatus: "PENDING" | "READY" | "FAILED" | "SKIPPED";
        recommendationEmbeddingUpdatedAt: Date | null;
    }>;
    eventExists(eventId: string): Promise<boolean>;
    recordActivity(userId: string, eventId: string, activityType: "VIEW" | "SAVE" | "BOOK" | "RECOMMENDATION_CLICK"): Promise<void>;
}

const DEFAULT_CANDIDATE_SCAN_LIMIT = 500;

/**
 * Prisma-backed repository.
 * Note: To migrate to PostgreSQL pgvector later, replace getUpcomingEligibleEvents +
 * in-memory ranking with a parameterized SQL query using `<=>` cosine distance.
 */
export const prismaRecommendationRepository: RecommendationRepository = {
    async getUserContext(userId: string): Promise<UserRecommendationContext | null> {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                interests: true,
                recommendationEmbedding: true,
                recommendationEmbeddingStatus: true,
                recommendationEmbeddingUpdatedAt: true,
                bookings: {
                    orderBy: { createdAt: "desc" },
                    select: {
                        eventId: true,
                        event: {
                            select: {
                                category: true,
                            },
                        },
                    },
                },
            },
        });

        if (!user) {
            return null;
        }

        return {
            id: user.id,
            interests: user.interests,
            recommendationEmbedding: user.recommendationEmbedding,
            recommendationEmbeddingStatus: user.recommendationEmbeddingStatus,
            recommendationEmbeddingUpdatedAt: user.recommendationEmbeddingUpdatedAt,
            bookedEventIds: user.bookings.map((b) => b.eventId),
            bookedCategories: [
                ...new Set(user.bookings.map((b) => b.event.category).filter(Boolean)),
            ],
        };
    },

    async getUpcomingEligibleEvents(options: {
        excludeEventIds: string[];
        now: Date;
        limit?: number;
    }): Promise<EligibleEventCandidate[]> {
        const events = await prisma.event.findMany({
            where: {
                isActive: true,
                status: "PUBLISHED",
                date: { gt: options.now },
                ...(options.excludeEventIds.length > 0
                    ? { id: { notIn: options.excludeEventIds } }
                    : {}),
            },
            take: options.limit ?? DEFAULT_CANDIDATE_SCAN_LIMIT,
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                title: true,
                description: true,
                category: true,
                location: true,
                date: true,
                capacity: true,
                createdAt: true,
                embedding: true,
                _count: {
                    select: {
                        bookings: true,
                    },
                },
            },
        });

        return events
            .filter((event) => event.capacity === null || event._count.bookings < event.capacity)
            .map((event) => ({
                id: event.id,
                title: event.title,
                description: event.description,
                category: event.category,
                location: event.location,
                date: event.date,
                capacity: event.capacity,
                createdAt: event.createdAt,
                embedding: event.embedding,
                bookingCount: event._count.bookings,
            }));
    },

    async getEventForSimilarity(eventId: string): Promise<TargetEventForSimilarity | null> {
        return await prisma.event.findUnique({
            where: { id: eventId },
            select: {
                id: true,
                title: true,
                category: true,
                status: true,
                isActive: true,
                embedding: true,
            },
        });
    },

    async updateUserInterests(userId: string, interests: string[]) {
        return await prisma.user.update({
            where: { id: userId },
            data: {
                interests,
                recommendationEmbeddingStatus: "PENDING",
            },
            select: {
                interests: true,
                recommendationEmbeddingStatus: true,
                recommendationEmbeddingUpdatedAt: true,
            },
        });
    },

    async eventExists(eventId: string): Promise<boolean> {
        const found = await prisma.event.findUnique({
            where: { id: eventId },
            select: { id: true },
        });
        return Boolean(found);
    },

    async recordActivity(userId, eventId, activityType): Promise<void> {
        await prisma.recommendationActivity.create({
            data: {
                userId,
                eventId,
                activityType,
            },
        });
    },
};
