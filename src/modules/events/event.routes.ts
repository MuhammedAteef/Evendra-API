import Router from "express";
import * as eventController from "./event.controller";
import { validate } from "../../middlewares/validation.middleware.js";
import { createEventSchema, updateEventSchema } from "./event.validation.js";


const router = Router();

router.get("/", eventController.getEvents);

router.get("/:id", eventController.getEventById);

router.post("/", validate(createEventSchema), eventController.createEvent);

router.put("/:id", validate(updateEventSchema), eventController.updateEvent);

router.delete("/:id", eventController.deleteEvent);

export default router;