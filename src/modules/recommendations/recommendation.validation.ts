import { z } from "zod";
import { AppError } from "../../utils/AppError.js";
import { DEFAULT_RECOMMENDATION_LIMIT, MAX_RECOMMENDATION_LIMIT } from "./recommendation.types.js";

export const validateEventUuid = (eventId: string): void => {
    if (!z.uuid().safeParse(eventId).success) {
        throw new AppError("Invalid event ID", 400);
    }
};

export const updateInterestsSchema = z.object({
    interests: z
        .array(
            z
                .string()
                .trim()
                .min(2, "Each interest must be at least 2 characters")
                .max(60, "Each interest must be at most 60 characters")
        )
        .min(1, "Select at least 1 interest")
        .max(15, "You can select at most 15 interests"),
});

export const recordActivitySchema = z.object({
    eventId: z.uuid("Invalid event ID"),
    activityType: z.enum(["VIEW", "SAVE", "RECOMMENDATION_CLICK"]),
});

export const parseRecommendationLimit = (rawLimit: unknown): number => {
    if (rawLimit === undefined || rawLimit === null || rawLimit === "") {
        return DEFAULT_RECOMMENDATION_LIMIT;
    }

    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_RECOMMENDATION_LIMIT) {
        throw new AppError(
            `limit must be an integer between 1 and ${MAX_RECOMMENDATION_LIMIT}`,
            400
        );
    }

    return parsed;
};

export type UpdateInterestsInput = z.infer<typeof updateInterestsSchema>;
export type RecordActivityInput = z.infer<typeof recordActivitySchema>;
