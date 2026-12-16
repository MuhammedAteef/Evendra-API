import { z } from "zod";
import { AppError } from "../../utils/AppError.js";

export const validateOrganizerId = (id: string): void => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid organizer ID", 400);
    }
};

export const updateOrganizerSchema = z.object({
    organizationName: z.string().min(2).max(150).optional(),
    phone: z.string().max(30).nullable().optional(),
    description: z.string().max(1000).nullable().optional(),
    website: z.string().url().nullable().optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field must be provided",
});

export type UpdateOrganizerInput = z.infer<typeof updateOrganizerSchema>;
