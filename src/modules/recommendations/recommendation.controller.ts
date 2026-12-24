import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../utils/AppError.js";
import { recommendationService } from "./recommendation.service.js";
import { parseRecommendationLimit } from "./recommendation.validation.js";

export const createRecommendationController = (service = recommendationService) => {
    const getMyRecommendations = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!req.user) {
                throw new AppError("Unauthorized", 401);
            }

            const limit = parseRecommendationLimit(req.query.limit);
            const result = await service.getRecommendationsForUser(req.user.id, limit);

            res.status(200).json({
                success: true,
                strategy: result.strategy,
                data: result.recommendations,
            });
        } catch (error) {
            next(error);
        }
    };

    const getMyInterests = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!req.user) {
                throw new AppError("Unauthorized", 401);
            }

            const data = await service.getUserInterests(req.user.id);
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    };

    const updateMyInterests = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!req.user) {
                throw new AppError("Unauthorized", 401);
            }

            const { interests } = req.body as { interests: string[] };
            const data = await service.updateUserInterests(req.user.id, interests);

            res.status(200).json({
                success: true,
                message: "Interests updated successfully",
                data,
            });
        } catch (error) {
            next(error);
        }
    };

    const refreshMyRecommendations = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!req.user) {
                throw new AppError("Unauthorized", 401);
            }

            const result = await service.refreshUserRecommendations(req.user.id);

            res.status(200).json({
                success: true,
                message: result.message,
                data: {
                    refreshed: result.refreshed,
                    embeddingStatus: result.embeddingStatus,
                },
            });
        } catch (error) {
            next(error);
        }
    };

    const getSimilarEvents = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const { eventId } = req.params as { eventId: string };
            const limit = parseRecommendationLimit(req.query.limit);
            const result = await service.getSimilarEvents(eventId, req.user?.id, limit);

            res.status(200).json({
                success: true,
                strategy: result.strategy,
                data: result.recommendations,
            });
        } catch (error) {
            next(error);
        }
    };

    const recordActivity = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            if (!req.user) {
                throw new AppError("Unauthorized", 401);
            }

            const { eventId, activityType } = req.body as {
                eventId: string;
                activityType: "VIEW" | "SAVE" | "RECOMMENDATION_CLICK";
            };
            await service.recordActivity(req.user.id, eventId, activityType);

            res.status(201).json({
                success: true,
                message: "Activity recorded successfully",
            });
        } catch (error) {
            next(error);
        }
    };

    const retryEventEmbeddings = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const rawLimit = req.query.limit;
            const limit = rawLimit !== undefined ? parseRecommendationLimit(rawLimit) : 20;
            const result = await service.retryPendingEventEmbeddings(limit);

            res.status(200).json({
                success: true,
                message: "Event embedding retry completed",
                data: result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        getMyRecommendations,
        getMyInterests,
        updateMyInterests,
        refreshMyRecommendations,
        getSimilarEvents,
        recordActivity,
        retryEventEmbeddings,
    };
};

export const recommendationController = createRecommendationController();
