import Router from "express";
import { validate } from "../../middlewares/validation.middleware.js";
import * as authController from "./auth.controller.js";
import {
    attendeeRegistrationSchema,
    loginSchema,
    organizerRegistrationSchema,
} from "./auth.validation.js";

const router = Router();

router.post("/register", validate(attendeeRegistrationSchema), authController.registerAttendee);
router.post("/organizers/register", validate(organizerRegistrationSchema), authController.registerOrganizer);
router.post("/login", validate(loginSchema), authController.login);
router.post("/logout", authController.logout);

export default router;
