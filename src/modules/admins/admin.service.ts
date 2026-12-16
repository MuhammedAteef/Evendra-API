import prisma from "../../config/database.js";
import { AppError } from "../../utils/AppError.js";
import { validateOrganizerId } from "../organizers/organizer.validation.js";
import type { UpdateOrganizerVerificationInput } from "./admin.validation.js";

export const updateOrganizerVerification = async (
    organizerId: string,
    data: UpdateOrganizerVerificationInput,
) => {
    validateOrganizerId(organizerId);

    const organizer = await prisma.organizer.findUnique({
        where: { id: organizerId },
        select: { id: true },
    });
    if (!organizer) {
        throw new AppError("Organizer not found", 404);
    }

    return prisma.organizer.update({
        where: { id: organizerId },
        data: { verificationStatus: data.verificationStatus },
        select: {
            id: true,
            organizationName: true,
            verificationStatus: true,
        },
    });
};
