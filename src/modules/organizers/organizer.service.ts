import prisma from "../../config/database.js";
import { AppError } from "../../utils/AppError.js";
import type { UpdateOrganizerInput } from "./organizer.validation.js";
import { validateOrganizerId } from "./organizer.validation.js";

const publicProfileSelect = {
    id: true,
    organizationName: true,
    phone: true,
    description: true,
    website: true,
    verificationStatus: true,
    user: { select: { name: true } },
} as const;

export const getMyProfile = async (userId: string) => {
    const organizer = await prisma.organizer.findUnique({
        where: { userId },
        select: {
            id: true,
            userId: true,
            organizationName: true,
            phone: true,
            description: true,
            website: true,
            verificationStatus: true,
        },
    });

    if (!organizer) {
        throw new AppError("Organizer profile not found", 404);
    }

    return organizer;
};

export const updateMyProfile = async (userId: string, data: UpdateOrganizerInput) => {
    const existingOrganizer = await prisma.organizer.findUnique({
        where: { userId },
        select: { id: true },
    });
    if (!existingOrganizer) {
        throw new AppError("Organizer profile not found", 404);
    }

    return prisma.organizer.update({
        where: { userId },
        data,
        select: {
            id: true,
            userId: true,
            organizationName: true,
            phone: true,
            description: true,
            website: true,
            verificationStatus: true,
        },
    });
};

export const getPublicProfile = async (id: string) => {
    validateOrganizerId(id);
    const organizer = await prisma.organizer.findUnique({
        where: { id },
        select: publicProfileSelect,
    });
    if (!organizer) {
        throw new AppError("Organizer not found", 404);
    }
    return organizer;
};

export const getOrganizerEvents = async (id: string) => {
    validateOrganizerId(id);
    const organizer = await prisma.organizer.findUnique({
        where: { id },
        select: {
            id: true,
            events: {
                select: {
                    id: true,
                    title: true,
                    description: true,
                    location: true,
                    date: true,
                    isActive: true,
                    createdAt: true,
                },
                orderBy: { createdAt: "desc" },
            },
        },
    });
    if (!organizer) {
        throw new AppError("Organizer not found", 404);
    }
    return organizer.events;
};
