import prisma from "../../config/database.js";
import { Prisma } from "../../generated/prisma/client.js";
import { getAIProvider, type AIProvider } from "../../services/ai/index.js";
import { logger } from "../../utils/logger.js";
import {
    MAX_EVENT_EMBEDDING_RETRIES,
    type EventEmbeddingInput,
    type UserProfileActivityItem,
} from "./recommendation.types.js";

export interface EventEmbeddingFields {
    title?: string;
    description?: string;
    category?: string;
    location?: string;
    status?: "DRAFT" | "PUBLISHED" | "CANCELLED";
    isActive?: boolean;
}

export const buildEventEmbeddingText = (event: {
    title: string;
    description: string;
    category: string;
    location: string;
}): string => {
    return [
        `Title: ${event.title.trim()}`,
        `Description: ${event.description.trim()}`,
        `Category: ${event.category.trim()}`,
        `Location: ${event.location.trim()}`,
    ].join("\n");
};

export const hasEventEmbeddingContentChanged = (
    existing: EventEmbeddingFields,
    update: EventEmbeddingFields
): boolean => {
    return (
        (update.title !== undefined && update.title !== existing.title) ||
        (update.description !== undefined && update.description !== existing.description) ||
        (update.category !== undefined && update.category !== existing.category) ||
        (update.location !== undefined && update.location !== existing.location) ||
        (update.status !== undefined && update.status !== existing.status) ||
        (update.isActive !== undefined && update.isActive !== existing.isActive)
    );
};

/**
 * Builds a weighted text representation of a user's preference profile.
 * Explicit interests are prioritized, followed by booked, saved, clicked, and viewed events.
 */
export const buildUserPreferenceText = (input: {
    interests: string[];
    bookedEvents: Array<{ title: string; category: string; description: string; location: string }>;
    activities: UserProfileActivityItem[];
}): string | null => {
    const sections: string[] = [];
    const interests = input.interests.map((i) => i.trim()).filter(Boolean);

    if (interests.length > 0) {
        // Repeating explicit interests as primary and reinforcing label gives them stronger semantic weight.
        sections.push(`Primary Interests (high weight): ${interests.join(", ")}`);
        sections.push(`Preferred Event Categories: ${interests.join(", ")}`);
    }

    const booked = input.bookedEvents.slice(0, 10);
    if (booked.length > 0) {
        const bookedSummary = booked
            .map((e) => `${e.title} [${e.category}] (${e.location})`)
            .join("; ");
        sections.push(`Recently Booked Events (high weight): ${bookedSummary}`);

        const bookedCategories = [...new Set(booked.map((e) => e.category.trim()).filter(Boolean))];
        if (bookedCategories.length > 0) {
            sections.push(`Booked Event Categories: ${bookedCategories.join(", ")}`);
        }
    }

    const saved = deduplicateActivities(
        input.activities.filter((a) => a.activityType === "SAVE"),
        8
    );
    if (saved.length > 0) {
        const savedSummary = saved
            .map((a) => `${a.event.title} [${a.event.category}]`)
            .join("; ");
        sections.push(`Saved Events (medium weight): ${savedSummary}`);
    }

    const engaged = deduplicateActivities(
        input.activities.filter(
            (a) => a.activityType === "RECOMMENDATION_CLICK" || a.activityType === "VIEW"
        ),
        10
    );
    if (engaged.length > 0) {
        const engagedSummary = engaged
            .map((a) => `${a.event.title} [${a.event.category}]`)
            .join("; ");
        sections.push(`Recently Viewed Events (low weight): ${engagedSummary}`);
    }

    if (sections.length === 0) {
        return null;
    }

    return sections.join("\n");
};

const deduplicateActivities = (
    items: UserProfileActivityItem[],
    limit: number
): UserProfileActivityItem[] => {
    const seen = new Set<string>();
    const result: UserProfileActivityItem[] = [];

    for (const item of items) {
        const key = `${item.event.title}|${item.event.category}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        result.push(item);
        if (result.length >= limit) {
            break;
        }
    }

    return result;
};

export const generateAndStoreEventEmbedding = async (
    eventId: string,
    provider: AIProvider = getAIProvider()
): Promise<boolean> => {
    const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: {
            id: true,
            title: true,
            description: true,
            category: true,
            location: true,
            status: true,
            isActive: true,
        },
    });

    if (!event) {
        return false;
    }

    return generateAndStoreEventEmbeddingForRecord(event, provider);
};

export const generateAndStoreEventEmbeddingForRecord = async (
    event: EventEmbeddingInput,
    provider: AIProvider = getAIProvider()
): Promise<boolean> => {
    if (event.status === "CANCELLED" || !event.isActive) {
        await prisma.event.update({
            where: { id: event.id },
            data: {
                embeddingStatus: "SKIPPED",
                embeddingLastError: null,
            },
        });
        return false;
    }

    if (!provider.isConfigured()) {
        await prisma.event.update({
            where: { id: event.id },
            data: {
                embeddingStatus: "PENDING",
                embeddingLastError: "AI provider is not configured",
            },
        });
        return false;
    }

    try {
        const text = buildEventEmbeddingText(event);
        const vector = await provider.generateEmbedding(text, "RETRIEVAL_DOCUMENT", {
            title: event.title,
        });

        await prisma.event.update({
            where: { id: event.id },
            data: {
                embedding: vector,
                embeddingUpdatedAt: new Date(),
                embeddingStatus: "READY",
                embeddingRetries: 0,
                embeddingLastError: null,
            },
        });

        logger.info({ eventId: event.id, dimensions: vector.length }, "Event embedding generated");
        return true;
    } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";

        await prisma.event.update({
            where: { id: event.id },
            data: {
                embeddingStatus: "FAILED",
                embeddingRetries: { increment: 1 },
                embeddingLastError: message,
            },
        });

        logger.warn({ eventId: event.id, err: message }, "Failed to generate event embedding");
        return false;
    }
};

/**
 * Triggers non-blocking event embedding generation so core event creation/updates never fail or stall.
 */
export const scheduleEventEmbeddingGeneration = (eventId: string): void => {
    setImmediate(() => {
        void generateAndStoreEventEmbedding(eventId).catch((error: unknown) => {
            logger.error({ eventId, err: error }, "Unhandled error during scheduled event embedding");
        });
    });
};

export const retryFailedEventEmbeddings = async (
    limit: number = 20,
    provider: AIProvider = getAIProvider()
): Promise<{ attempted: number; succeeded: number; failed: number }> => {
    if (!provider.isConfigured()) {
        return { attempted: 0, succeeded: 0, failed: 0 };
    }

    const events = await prisma.event.findMany({
        where: {
            status: { not: "CANCELLED" },
            isActive: true,
            embeddingStatus: { in: ["FAILED", "PENDING"] },
            embeddingRetries: { lt: MAX_EVENT_EMBEDDING_RETRIES },
        },
        orderBy: [{ embeddingRetries: "asc" }, { updatedAt: "asc" }],
        take: limit,
        select: {
            id: true,
            title: true,
            description: true,
            category: true,
            location: true,
            status: true,
            isActive: true,
        },
    });

    let succeeded = 0;
    let failed = 0;

    for (const event of events) {
        const ok = await generateAndStoreEventEmbeddingForRecord(event, provider);
        if (ok) {
            succeeded++;
        } else {
            failed++;
        }
    }

    return { attempted: events.length, succeeded, failed };
};

export const generateAndStoreUserEmbedding = async (
    userId: string,
    provider: AIProvider = getAIProvider()
): Promise<{ updated: boolean; status: "PENDING" | "READY" | "FAILED" | "SKIPPED" }> => {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            interests: true,
            bookings: {
                orderBy: { createdAt: "desc" },
                take: 10,
                select: {
                    event: {
                        select: {
                            title: true,
                            category: true,
                            description: true,
                            location: true,
                        },
                    },
                },
            },
            activities: {
                orderBy: { createdAt: "desc" },
                take: 30,
                select: {
                    activityType: true,
                    createdAt: true,
                    event: {
                        select: {
                            title: true,
                            category: true,
                            description: true,
                            location: true,
                        },
                    },
                },
            },
        },
    });

    if (!user) {
        return { updated: false, status: "SKIPPED" };
    }

    const profileText = buildUserPreferenceText({
        interests: user.interests,
        bookedEvents: user.bookings.map((b) => b.event),
        activities: user.activities,
    });

    if (!profileText) {
        await prisma.user.update({
            where: { id: userId },
            data: {
                recommendationEmbedding: Prisma.DbNull,
                recommendationEmbeddingUpdatedAt: null,
                recommendationEmbeddingStatus: "PENDING",
            },
        });
        return { updated: false, status: "PENDING" };
    }

    if (!provider.isConfigured()) {
        await prisma.user.update({
            where: { id: userId },
            data: {
                recommendationEmbeddingStatus: "PENDING",
            },
        });
        return { updated: false, status: "PENDING" };
    }

    try {
        const vector = await provider.generateEmbedding(profileText, "RETRIEVAL_QUERY");

        await prisma.user.update({
            where: { id: userId },
            data: {
                recommendationEmbedding: vector,
                recommendationEmbeddingUpdatedAt: new Date(),
                recommendationEmbeddingStatus: "READY",
            },
        });

        logger.info({ userId, dimensions: vector.length }, "User preference embedding generated");
        return { updated: true, status: "READY" };
    } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";

        await prisma.user.update({
            where: { id: userId },
            data: {
                recommendationEmbeddingStatus: "FAILED",
            },
        });

        logger.warn({ userId, err: message }, "Failed to generate user preference embedding");
        return { updated: false, status: "FAILED" };
    }
};

export const scheduleUserEmbeddingRefresh = (userId: string): void => {
    setImmediate(() => {
        void generateAndStoreUserEmbedding(userId).catch((error: unknown) => {
            logger.error({ userId, err: error }, "Unhandled error during scheduled user embedding refresh");
        });
    });
};
