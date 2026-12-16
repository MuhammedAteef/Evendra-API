import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError.js";

type UserRole = NonNullable<Request["user"]>["role"];

export const authorize = (...roles: UserRole[]) =>
    (req: Request, res: Response, next: NextFunction): void => {
        if (!req.user) {
            next(new AppError("Unauthorized", 401));
            return;
        }

        if (!roles.includes(req.user.role)) {
            next(new AppError("Forbidden", 403));
            return;
        }

        next();
    };
