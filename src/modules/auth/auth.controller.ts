import type { NextFunction, Request, Response } from "express";
import * as authService from "./auth.service.js";
import {
    SESSION_COOKIE_NAME,
    sessionClearCookieOptions,
    sessionCookieOptions,
} from "../../utils/session.js";

export const registerAttendee = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const user = await authService.registerAttendee(req.body);
        res.status(201).json({ success: true, data: user });
    } catch (error) {
        next(error);
    }
};

export const registerOrganizer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const result = await authService.registerOrganizer(req.body);
        res.status(201).json({ success: true, data: result });
    } catch (error) {
        next(error);
    }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { token, user } = await authService.login(req.body);
        res.cookie(SESSION_COOKIE_NAME, token, sessionCookieOptions);
        res.status(200).json({ success: true, data: { user } });
    } catch (error) {
        next(error);
    }
};

export const logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];
        await authService.logout(typeof token === "string" ? token : undefined);
        res.clearCookie(SESSION_COOKIE_NAME, sessionClearCookieOptions);
        res.status(200).json({ success: true, message: "Logged out successfully" });
    } catch (error) {
        next(error);
    }
};
