import {z} from "zod";
import { AppError } from "../../utils/AppError";

export const validateEventId = (id: string) => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid event ID", 400);
    }
};

export const createEventSchema = z.object({
    title: z.string().min(3).max(100),
    description: z.string().min(10).max(500),
    date: z.string().refine((date) => !isNaN(Date.parse(date)), {
        message: "Invalid date format",
    }),
    location: z.string().min(3).max(100),
});

export const updateEventSchema = z.object({
    title: z.string().min(3).max(100).optional(),
    description: z.string().min(10).max(500).optional(),
    date: z.string().refine((date) => !isNaN(Date.parse(date)), {
        message: "Invalid date format",
    }).optional(),
    location: z.string().min(3).max(100).optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;