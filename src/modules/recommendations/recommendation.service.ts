import { AppError } from "../../utils/AppError.js";
import { InMemoryRecommendationCache } from "./recommendation.cache.js";
import {
    generateAndStoreUserEmbedding,
    retryFailedEventEmbeddings,
    scheduleUserEmbeddingRefresh,
} from "./embedding.service.js";
import {
    prismaRecommendationRepository,
    type RecommendationRepository,
} from "./recommendation.repository.js";
import {
    AVAILABLE_INTERESTS,
    DEFAULT_RECOMMENDATION_LIMIT,
    type EligibleEventCandidate,
    type RecommendationItem,
    type RecommendationResult,
    type UserInterestsResponse,
} from "./recommendation.types.js";
import { validateEventUuid } from "./recommendation.validation.js";
import { isValidEmbedding, rankBySimilarity } from "./similarity.js";

export interface RecommendationServiceDependencies {
    repository?: RecommendationRepository;
    refreshUserEmbedding?: (
        userId: string
    ) => Promise<{ updated: boolean; status: "PENDING" | "READY" | "FAILED" | "SKIPPED" }>;
    scheduleUserEmbedding?: (userId: string) => void;
    retryEventEmbeddings?: (
        limit?: number
    ) => Promise<{ attempted: number; succeeded: number; failed: number }>;
    now?: () => Date;
}

const recommendationCache = new InMemoryRecommendationCache<RecommendationResult>(5 * 60 * 1000, 1000);

export const invalidateUserRecommendationCache = (userId: string): void => {
    recommendationCache.deleteByPrefix(`user:${userId}:`);
};

export const clearRecommendationCache = (): void => {
    recommendationCache.clear();
};

const roundScore = (value: number): number => Math.round(value * 1000) / 1000;

const normalizeInterests = (interests: string[]): string[] => {
    const canonicalByLower = new Map<string, string>();
    for (const item of AVAILABLE_INTERESTS) {
        canonicalByLower.set(item.toLowerCase(), item);
    }

    const seen = new Set<string>();
    const normalized: string[] = [];

    for (const raw of interests) {
        const trimmed = raw.trim();
        if (!trimmed) {
            continue;
        }
        const canonical = canonicalByLower.get(trimmed.toLowerCase()) ?? trimmed;
        const key = canonical.toLowerCase();
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        normalized.push(canonical);
    }

    return normalized;
};

const findMatchedInterest = (event: EligibleEventCandidate, interests: string[]): string | null => {
    const haystack = `${event.title} ${event.category} ${event.description}`.toLowerCase();

    for (const interest of interests) {
        const needle = interest.toLowerCase();
        if (event.category.toLowerCase() === needle || haystack.includes(needle)) {
            return interest;
        }
    }

    return null;
};

const buildPersonalizedReason = (
    event: EligibleEventCandidate,
    interests: string[],
    bookedCategories: string[],
    similarity: number
): string => {
    const matchedInterest = findMatchedInterest(event, interests);
    if (matchedInterest) {
        return `Matches your interest in ${matchedInterest}`;
    }

    const matchedBookedCategory = bookedCategories.find(
        (cat) => cat.toLowerCase() === event.category.toLowerCase()
    );
    if (matchedBookedCategory) {
        return `Similar to ${matchedBookedCategory} events you previously booked`;
    }

    if (similarity >= 0.75) {
        return "Strongly matches your preferences and past activity";
    }

    return "Recommended based on your interests and activity";
};

const toRecommendationItem = (
    event: EligibleEventCandidate,
    similarity: number,
    reason: string
): RecommendationItem => ({
    eventId: event.id,
    title: event.title,
    description: event.description,
    category: event.category,
    location: event.location,
    date: event.date.toISOString(),
    capacity: event.capacity,
    availableSpots: event.capacity === null ? null : Math.max(0, event.capacity - event.bookingCount),
    similarity: roundScore(similarity),
    reason,
});

const sortPopularEvents = (events: EligibleEventCandidate[]): EligibleEventCandidate[] => {
    return [...events].sort((a, b) => {
        if (b.bookingCount !== a.bookingCount) {
            return b.bookingCount - a.bookingCount;
        }
        return b.createdAt.getTime() - a.createdAt.getTime();
    });
};

export const createRecommendationService = (deps: RecommendationServiceDependencies = {}) => {
    const repository = deps.repository ?? prismaRecommendationRepository;
    const refreshEmbeddingFn = deps.refreshUserEmbedding ?? ((userId) => generateAndStoreUserEmbedding(userId));
    const scheduleEmbeddingFn = deps.scheduleUserEmbedding ?? scheduleUserEmbeddingRefresh;
    const retryEventsFn = deps.retryEventEmbeddings ?? ((limit) => retryFailedEventEmbeddings(limit));
    const nowFn = deps.now ?? (() => new Date());

    const getRecommendationsForUser = async (
        userId: string,
        limit: number = DEFAULT_RECOMMENDATION_LIMIT
    ): Promise<RecommendationResult> => {
        const cacheKey = `user:${userId}:limit:${limit}`;
        const cached = recommendationCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const user = await repository.getUserContext(userId);
        if (!user) {
            throw new AppError("User not found", 404);
        }

        const candidates = await repository.getUpcomingEligibleEvents({
            excludeEventIds: user.bookedEventIds,
            now: nowFn(),
        });

        let result: RecommendationResult;

        if (candidates.length === 0) {
            result = {
                strategy:
                    user.interests.length > 0 || user.bookedEventIds.length > 0
                        ? "personalized"
                        : "popular_fallback",
                recommendations: [],
            };
        } else if (
            isValidEmbedding(user.recommendationEmbedding) &&
            (user.interests.length > 0 || user.bookedEventIds.length > 0)
        ) {
            const ranked = rankBySimilarity(
                user.recommendationEmbedding,
                candidates,
                (event) => event.embedding,
                limit
            );

            if (ranked.length > 0) {
                result = {
                    strategy: "personalized",
                    recommendations: ranked.map(({ item, similarity }) =>
                        toRecommendationItem(
                            item,
                            similarity,
                            buildPersonalizedReason(item, user.interests, user.bookedCategories, similarity)
                        )
                    ),
                };
            } else {
                // No candidate events have valid embeddings yet; fall back gracefully.
                result = buildInterestOrPopularFallback(candidates, user.interests, user.bookedCategories, limit);
            }
        } else {
            result = buildInterestOrPopularFallback(candidates, user.interests, user.bookedCategories, limit);
        }

        recommendationCache.set(cacheKey, result);
        return result;
    };

    const getSimilarEvents = async (
        eventId: string,
        userId: string | undefined,
        limit: number = DEFAULT_RECOMMENDATION_LIMIT
    ): Promise<RecommendationResult> => {
        validateEventUuid(eventId);

        const targetEvent = await repository.getEventForSimilarity(eventId);
        if (!targetEvent) {
            throw new AppError("Event not found", 404);
        }

        const excludeEventIds = [eventId];
        if (userId) {
            const user = await repository.getUserContext(userId);
            if (user) {
                excludeEventIds.push(...user.bookedEventIds);
            }
        }

        const candidates = await repository.getUpcomingEligibleEvents({
            excludeEventIds: [...new Set(excludeEventIds)],
            now: nowFn(),
        });

        if (candidates.length === 0) {
            return { strategy: "event_similarity", recommendations: [] };
        }

        if (isValidEmbedding(targetEvent.embedding)) {
            const ranked = rankBySimilarity(
                targetEvent.embedding,
                candidates,
                (event) => event.embedding,
                limit
            );

            if (ranked.length > 0) {
                return {
                    strategy: "event_similarity",
                    recommendations: ranked.map(({ item, similarity }) =>
                        toRecommendationItem(
                            item,
                            similarity,
                            item.category.toLowerCase() === targetEvent.category.toLowerCase()
                                ? `Similar ${targetEvent.category} event to ${targetEvent.title}`
                                : `Similar to ${targetEvent.title}`
                        )
                    ),
                };
            }
        }

        // Category/popularity fallback when embeddings are unavailable.
        const sameCategory = sortPopularEvents(
            candidates.filter((c) => c.category.toLowerCase() === targetEvent.category.toLowerCase())
        );
        const others = sortPopularEvents(
            candidates.filter((c) => c.category.toLowerCase() !== targetEvent.category.toLowerCase())
        );
        const ordered = [...sameCategory, ...others].slice(0, limit);

        return {
            strategy: "category_fallback",
            recommendations: ordered.map((item) => {
                const sameCat = item.category.toLowerCase() === targetEvent.category.toLowerCase();
                return toRecommendationItem(
                    item,
                    sameCat ? 0.5 : 0,
                    sameCat
                        ? `Another upcoming ${targetEvent.category} event`
                        : "Popular upcoming event you might like"
                );
            }),
        };
    };

    const getUserInterests = async (userId: string): Promise<UserInterestsResponse> => {
        const user = await repository.getUserContext(userId);
        if (!user) {
            throw new AppError("User not found", 404);
        }

        return {
            interests: user.interests,
            availableInterests: AVAILABLE_INTERESTS,
            embeddingStatus: user.recommendationEmbeddingStatus,
            embeddingUpdatedAt: user.recommendationEmbeddingUpdatedAt
                ? user.recommendationEmbeddingUpdatedAt.toISOString()
                : null,
        };
    };

    const updateUserInterests = async (
        userId: string,
        rawInterests: string[]
    ): Promise<UserInterestsResponse> => {
        const interests = normalizeInterests(rawInterests);
        if (interests.length === 0) {
            throw new AppError("Please provide at least one valid interest", 400);
        }

        const existing = await repository.getUserContext(userId);
        if (!existing) {
            throw new AppError("User not found", 404);
        }

        const updated = await repository.updateUserInterests(userId, interests);
        invalidateUserRecommendationCache(userId);

        // Refresh user preference embedding asynchronously so interest updates stay fast and resilient.
        scheduleEmbeddingFn(userId);

        return {
            interests: updated.interests,
            availableInterests: AVAILABLE_INTERESTS,
            embeddingStatus: updated.recommendationEmbeddingStatus,
            embeddingUpdatedAt: updated.recommendationEmbeddingUpdatedAt
                ? updated.recommendationEmbeddingUpdatedAt.toISOString()
                : null,
        };
    };

    const refreshUserRecommendations = async (userId: string) => {
        const user = await repository.getUserContext(userId);
        if (!user) {
            throw new AppError("User not found", 404);
        }

        const refreshResult = await refreshEmbeddingFn(userId);
        invalidateUserRecommendationCache(userId);

        return {
            refreshed: refreshResult.updated,
            embeddingStatus: refreshResult.status,
            message:
                refreshResult.status === "READY"
                    ? "Recommendation profile refreshed successfully"
                    : refreshResult.status === "FAILED"
                        ? "Unable to refresh AI embedding right now; fallback recommendations remain available"
                        : "Add interests or book events to generate a personalized recommendation profile",
        };
    };

    const recordActivity = async (
        userId: string,
        eventId: string,
        activityType: "VIEW" | "SAVE" | "RECOMMENDATION_CLICK"
    ): Promise<void> => {
        validateEventUuid(eventId);
        const exists = await repository.eventExists(eventId);
        if (!exists) {
            throw new AppError("Event not found", 404);
        }

        await repository.recordActivity(userId, eventId, activityType);

        if (activityType === "SAVE") {
            invalidateUserRecommendationCache(userId);
            scheduleEmbeddingFn(userId);
        }
    };

    const retryPendingEventEmbeddings = async (limit: number = 20) => {
        return await retryEventsFn(limit);
    };

    return {
        getRecommendationsForUser,
        getSimilarEvents,
        getUserInterests,
        updateUserInterests,
        refreshUserRecommendations,
        recordActivity,
        retryPendingEventEmbeddings,
    };
};

const buildInterestOrPopularFallback = (
    candidates: EligibleEventCandidate[],
    interests: string[],
    bookedCategories: string[],
    limit: number
): RecommendationResult => {
    const preferredTerms = [...new Set([...interests, ...bookedCategories])];

    if (preferredTerms.length > 0) {
        const matched: Array<{ event: EligibleEventCandidate; matchedTerm: string }> = [];
        const unmatched: EligibleEventCandidate[] = [];

        for (const event of sortPopularEvents(candidates)) {
            const matchedTerm = findMatchedInterest(event, preferredTerms);
            if (matchedTerm) {
                matched.push({ event, matchedTerm });
            } else {
                unmatched.push(event);
            }
        }

        if (matched.length > 0) {
            const combined: RecommendationItem[] = [];

            for (const { event, matchedTerm } of matched.slice(0, limit)) {
                const isExplicit = interests.some((i) => i.toLowerCase() === matchedTerm.toLowerCase());
                combined.push(
                    toRecommendationItem(
                        event,
                        0.6,
                        isExplicit
                            ? `Matches your interest in ${matchedTerm}`
                            : `Matches your past interest in ${matchedTerm}`
                    )
                );
            }

            if (combined.length < limit) {
                for (const event of unmatched.slice(0, limit - combined.length)) {
                    combined.push(
                        toRecommendationItem(
                            event,
                            0,
                            `Popular upcoming ${event.category} event`
                        )
                    );
                }
            }

            return {
                strategy: "interest_fallback",
                recommendations: combined,
            };
        }
    }

    const popular = sortPopularEvents(candidates).slice(0, limit);
    return {
        strategy: "popular_fallback",
        recommendations: popular.map((event) =>
            toRecommendationItem(
                event,
                0,
                event.bookingCount > 0
                    ? `Popular upcoming ${event.category} event`
                    : `Recently published upcoming ${event.category} event`
            )
        ),
    };
};

export const recommendationService = createRecommendationService();
