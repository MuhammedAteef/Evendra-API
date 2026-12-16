import type { Request, Response, NextFunction } from "express";
import prisma from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import { hashSessionToken, SESSION_COOKIE_NAME } from "../utils/session.js";

export const authMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof token !== "string" || token.length === 0) {
        next(new AppError("Unauthorized", 401));
        return;
    }

    try {
        const session = await prisma.session.findUnique({
            where: { tokenHash: hashSessionToken(token) },
            select: {
                expiresAt: true,
                user: {
                    select: { id: true, name: true, email: true, role: true, isActive: true },
                },
            },
        });

        if (!session || session.expiresAt <= new Date() || !session.user.isActive) {
            next(new AppError("Unauthorized", 401));
            return;
        }

        req.user = {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
            role: session.user.role,
        };
        next();
    } catch (error) {
        next(error);
    }
};