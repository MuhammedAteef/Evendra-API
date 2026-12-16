import Router from "express";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/authorize.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";
import * as adminController from "./admin.controller.js";
import { updateOrganizerVerificationSchema } from "./admin.validation.js";

const router = Router();

router.patch(
    "/organizers/:id/verification",
    authorize("ADMIN"),
    validate(updateOrganizerVerificationSchema),
    adminController.updateOrganizerVerification,
);

export default router;
