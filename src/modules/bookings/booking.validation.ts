import { z } from "zod";
import { AppError } from "../../utils/AppError.js";

export const validateBookingId = (id: string) => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid booking ID", 400);
    }
};

export const validateBookingUserId = (id: string) => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid user ID", 400);
    }
};

export const validateBookingEventId = (id: string) => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid event ID", 400);
    }
};

export const createBookingSchema = z.object({
    userId: z.uuid(),
    eventId: z.uuid(),
});

export const updateBookingSchema = z.object({
    userId: z.uuid().optional(),
    eventId: z.uuid().optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
