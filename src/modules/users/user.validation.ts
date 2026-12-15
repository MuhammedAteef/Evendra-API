import { z } from "zod";
import { AppError } from "../../utils/AppError";

export const validateUserId = (id: string) => {
    if (!z.uuid().safeParse(id).success) {
        throw new AppError("Invalid user ID", 400);
    }
};

export const createUserSchema = z.object({
    name: z.string().min(3).max(100),

    email: z.string().email(),

    password: z.string().min(8),
});

export const updateUserSchema = z.object({
    name: z.string().min(3).max(100).optional(),
    isActive: z.boolean().optional()
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;