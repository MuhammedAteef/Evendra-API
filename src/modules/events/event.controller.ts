import { Request, Response, NextFunction } from "express";
import * as eventService from "./event.service";
import { AppError } from "../../utils/AppError.js";

export const getEvents = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const pageSize = parseInt(req.query.pageSize as string) || undefined;
        const pageNumber = parseInt(req.query.pageNumber as string) || undefined;

        const events = await eventService.getEvents(pageSize, pageNumber);

        res.status(200).json({ success: true, data: events });
    } catch (error) {
        next(error);
    }
};

export const getEventById = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const event = await eventService.getEventById(id);

        res.status(200).json({ success: true, data: event });
    } catch (error) {
        next(error);
    }
};

export const createEvent = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        if (!req.user) {
            throw new AppError("Unauthorized", 401);
        }
        const event = await eventService.createEvent(req.body, req.user.id);
        res.status(201).json({ success: true, data: event });
    } catch (error) {
        next(error);
    }
};

export const updateEvent = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const event = await eventService.updateEvent(id, req.body);

        res.status(200).json({ success: true,message: "Event updated successfully", data: event });
    } catch (error) {
        next(error);
    }
};

export const deleteEvent = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        await eventService.deleteEvent(id);

        res.status(200).json({ success: true, message: "Event deleted successfully" });
    } catch (error) {
        next(error);
    }       
};
