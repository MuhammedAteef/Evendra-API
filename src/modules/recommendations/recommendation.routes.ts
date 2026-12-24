import Router from "express";
import { rateLimit } from "express-rate-limit";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/authorize.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";
import {
    createRecommendationController,
    recommendationController,
} from "./recommendation.controller.js";
import { recommendationService } from "./recommendation.service.js";
import { recordActivitySchema, updateInterestsSchema } from "./recommendation.validation.js";

const recommendationReadLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many recommendation requests. Please try again later.",
    },
});

const recommendationRefreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many recommendation refresh requests. Please try again later.",
    },
});

const retryEmbeddingsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many embedding retry requests. Please try again later.",
    },
});

export const createRecommendationRouter = (
    controller = recommendationController,
    auth = authMiddleware,
    options?: { disableRateLimit?: boolean }
) => {
    const router = Router();
    const readLimit = options?.disableRateLimit ? [] : [recommendationReadLimiter];
    const refreshLimit = options?.disableRateLimit ? [] : [recommendationRefreshLimiter];
    const retryLimit = options?.disableRateLimit ? [] : [retryEmbeddingsLimiter];

    router.use(auth);

    router.get("/me", ...readLimit, controller.getMyRecommendations);
    router.get("/interests", ...readLimit, controller.getMyInterests);
    router.put("/interests", ...readLimit, validate(updateInterestsSchema), controller.updateMyInterests);
    router.post("/refresh", ...refreshLimit, controller.refreshMyRecommendations);
    router.get("/similar/:eventId", ...readLimit, controller.getSimilarEvents);
    router.post("/activities", ...readLimit, validate(recordActivitySchema), controller.recordActivity);
    router.post(
        "/events/retry-embeddings",
        authorize("ADMIN"),
        ...retryLimit,
        controller.retryEventEmbeddings
    );

    return router;
};

export { createRecommendationController, recommendationService };
export default createRecommendationRouter();
