import type { NextFunction, Request, Response } from "express";
import * as adminService from "./admin.service.js";

export const updateOrganizerVerification = async (
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const organizer = await adminService.updateOrganizerVerification(id, req.body);
        res.status(200).json({ success: true, data: organizer });
    } catch (error) {
        next(error);
    }
};
