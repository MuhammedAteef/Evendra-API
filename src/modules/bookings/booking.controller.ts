import type { Request, Response, NextFunction } from "express";
import * as bookingService from "./booking.service.js";

export const getBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const pageSize = parseInt(req.query.pageSize as string) || undefined;
        const pageNumber = parseInt(req.query.pageNumber as string) || undefined;
        const bookings = await bookingService.getBookings(pageSize, pageNumber);

        res.status(200).json({ success: true, data: bookings });
    } catch (error) {
        next(error);
    }
};

export const getBookingById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const booking = await bookingService.getBookingById(id);

        res.status(200).json({ success: true, data: booking });
    } catch (error) {
        next(error);
    }
};

export const getBookingsByUserId = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { userId } = req.params as { userId: string };
        const pageSize = parseInt(req.query.pageSize as string) || undefined;
        const pageNumber = parseInt(req.query.pageNumber as string) || undefined;
        const bookings = await bookingService.getBookingsByUserId(userId, pageSize, pageNumber);

        res.status(200).json({ success: true, data: bookings });
    } catch (error) {
        next(error);
    }
};

export const getBookingsByEventId = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { eventId } = req.params as { eventId: string };
        const pageSize = parseInt(req.query.pageSize as string) || undefined;
        const pageNumber = parseInt(req.query.pageNumber as string) || undefined;
        const bookings = await bookingService.getBookingsByEventId(eventId, pageSize, pageNumber);

        res.status(200).json({ success: true, data: bookings });
    } catch (error) {
        next(error);
    }
};

export const createBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const booking = await bookingService.createBooking(req.body);

        res.status(201).json({ success: true, message: "Booking created successfully", data: booking });
    } catch (error) {
        next(error);
    }
};

export const updateBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const booking = await bookingService.updateBooking(id, req.body);

        res.status(200).json({ success: true, message: "Booking updated successfully", data: booking });
    } catch (error) {
        next(error);
    }
};

export const deleteBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        await bookingService.deleteBooking(id);

        res.status(200).json({ success: true, message: "Booking deleted successfully" });
    } catch (error) {
        next(error);
    }
};
