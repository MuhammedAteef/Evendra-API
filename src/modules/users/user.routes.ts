import Router from "express";
import * as userController from "./user.controller";
import { validate } from "../../middlewares/validation.middleware.js";
import { createUserSchema, updateUserSchema } from "./user.validation.js";

const router = Router();

router.get("/", userController.getUsers);

router.get("/:id", userController.getUserById);

router.put("/:id", validate(updateUserSchema), userController.updateUser);

router.delete("/:id", userController.deleteUser);

export default router;


