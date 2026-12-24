import { z } from "zod";

const credentialsSchema = {
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8),
    interests: z.array(z.string())
};

export const attendeeRegistrationSchema = z.object(credentialsSchema).strict();

export const organizerRegistrationSchema = z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8),
    organizationName: z.string().min(5).max(150),
    phone: z.string().max(30).optional(),
    description: z.string().max(1000).optional(),
    website: z.string().url().optional(),
}).strict();

export const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
}).strict();

export type AttendeeRegistrationInput = z.infer<typeof attendeeRegistrationSchema>;
export type OrganizerRegistrationInput = z.infer<typeof organizerRegistrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
