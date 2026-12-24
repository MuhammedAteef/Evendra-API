export const AVAILABLE_INTERESTS = [
    "Technology",
    "Programming",
    "Artificial Intelligence",
    "Business",
    "Entrepreneurship",
    "Marketing",
    "Design",
    "Science",
    "Education",
] as const;

export type InterestCategory = (typeof AVAILABLE_INTERESTS)[number];

export const DEFAULT_RECOMMENDATION_LIMIT = 10;
export const MAX_RECOMMENDATION_LIMIT = 50;
export const MAX_EVENT_EMBEDDING_RETRIES = 5;
export const EXPECTED_EMBEDDING_DIMENSIONS = 768;

export type RecommendationStrategy =
    | "personalized"
    | "interest_fallback"
    | "popular_fallback"
    | "event_similarity"
    | "category_fallback";

export interface RecommendationItem {
    eventId: string;
    title: string;
    description: string;
    category: string;
    location: string;
    date: string;
    capacity: number | null;
    availableSpots: number | null;
    similarity: number;
    reason: string;
}

export interface RecommendationResult {
    strategy: RecommendationStrategy;
    recommendations: RecommendationItem[];
}

export interface UserInterestsResponse {
    interests: string[];
    availableInterests: readonly string[];
    embeddingStatus: "PENDING" | "READY" | "FAILED" | "SKIPPED";
    embeddingUpdatedAt: string | null;
}

export interface EventEmbeddingInput {
    id: string;
    title: string;
    description: string;
    category: string;
    location: string;
    status: "DRAFT" | "PUBLISHED" | "CANCELLED";
    isActive: boolean;
}

export interface UserProfileActivityItem {
    event: {
        title: string;
        category: string;
        description: string;
        location: string;
    };
    activityType: "VIEW" | "SAVE" | "BOOK" | "RECOMMENDATION_CLICK";
    createdAt: Date;
}

export interface EligibleEventCandidate {
    id: string;
    title: string;
    description: string;
    category: string;
    location: string;
    date: Date;
    capacity: number | null;
    createdAt: Date;
    embedding: unknown;
    bookingCount: number;
}
