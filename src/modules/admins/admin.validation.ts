import { z } from "zod";

export const updateOrganizerVerificationSchema = z.object({
    verificationStatus: z.enum(["APPROVED", "REJECTED"]),
}).strict();

export type UpdateOrganizerVerificationInput = z.infer<typeof updateOrganizerVerificationSchema>;
