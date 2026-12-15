import Router from "express";
import { validate } from "../../middlewares/validation.middleware.js";
import * as bookingController from "./booking.controller.js";
import { createBookingSchema, updateBookingSchema } from "./booking.validation.js";

const router = Router();

router.get("/", bookingController.getBookings);
router.get("/user/:userId", bookingController.getBookingsByUserId);
router.get("/event/:eventId", bookingController.getBookingsByEventId);
router.get("/:id", bookingController.getBookingById);
router.post("/", validate(createBookingSchema), bookingController.createBooking);
router.put("/:id", validate(updateBookingSchema), bookingController.updateBooking);
router.delete("/:id", bookingController.deleteBooking);

export default router;
