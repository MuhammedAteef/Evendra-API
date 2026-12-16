import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import * as organizerService from "./organizer.service.js";

export const getMyProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        if (!req.user) {
            throw new AppError("Unauthorized", 401);
        }
        const organizer = await organizerService.getMyProfile(req.user.id);
        res.status(200).json({ success: true, data: organizer });
    } catch (error) {
        next(error);
    }
};

export const updateMyProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        if (!req.user) {
            throw new AppError("Unauthorized", 401);
        }
        const organizer = await organizerService.updateMyProfile(req.user.id, req.body);
        res.status(200).json({ success: true, data: organizer });
    } catch (error) {
        next(error);
    }
};

export const getPublicProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const organizer = await organizerService.getPublicProfile(id);
        res.status(200).json({ success: true, data: organizer });
    } catch (error) {
        next(error);
    }
};

export const getOrganizerEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const events = await organizerService.getOrganizerEvents(id);
        res.status(200).json({ success: true, data: events });
    } catch (error) {
        next(error);
    }
};
