import Router from "express";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/authorize.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";
import * as organizerController from "./organizer.controller.js";
import { updateOrganizerSchema } from "./organizer.validation.js";

const router = Router();

router.get("/me", authMiddleware, authorize("ORGANIZER"), organizerController.getMyProfile);
router.patch("/me", authMiddleware, authorize("ORGANIZER"), validate(updateOrganizerSchema), organizerController.updateMyProfile);
router.get("/:id/events", organizerController.getOrganizerEvents);
router.get("/:id", organizerController.getPublicProfile);

export default router;
