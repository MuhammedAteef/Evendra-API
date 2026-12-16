import prisma from "../../config/database.js";
import { Prisma } from "../../generated/prisma/browser.js";
import { Prisma as PrismaRuntime } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/AppError.js";
import type {CreateEventInput, UpdateEventInput} from "./event.validation.js";
import { validateEventId } from "./event.validation.js";

const eventSelect = {
    id: true,
    title: true,
    description: true,
    date: true,
    location: true,
    createdAt: true,
    isActive: true,
} as const;

export const getEvents = async (pageSize: number = 6, pageNumber: number = 1) => {

    return await prisma.event.findMany({
        take: pageSize, 
        skip: (pageNumber - 1) * pageSize,
        select: eventSelect,
        orderBy: {
            createdAt: "desc",
        },
    });
}

export const getEventById = async (id: string) => {
    validateEventId(id);

    const existingEvent = await checkEventExists({ id }, eventSelect);

    if(!existingEvent) {
        throw new AppError("Event not found", 404);
    }

    return existingEvent;
}

export const createEvent = async (eventData: CreateEventInput, userId: string) => {
    const organizer = await prisma.organizer.findUnique({
        where: { userId },
        select: { id: true, verificationStatus: true },
    });

    if (!organizer) {
        throw new AppError("Organizer profile not found", 404);
    }
    if (organizer.verificationStatus !== "APPROVED") {
        throw new AppError("Organizer must be approved before creating events", 403);
    }

    const existingEvent = await checkEventExists({
        title_date_location: {
            title: eventData.title,
            date: new Date(eventData.date),
            location: eventData.location
        }
    });

    if(existingEvent) {
        throw new AppError("Event with this details already exists", 400);
    }

    return await prisma.event.create({
        data:{
            ...eventData,
            date: new Date(eventData.date),
            organizerId: organizer.id,
        }
    });
}

export const updateEvent = async (id: string, eventData: UpdateEventInput) => {
    validateEventId(id);

    const existingEvent = await checkEventExists({ id }, eventSelect);

    if(!existingEvent) {
        throw new AppError("Event not found", 404);
    }

    const duplicatedEvent = await prisma.event.findUnique({
        where: {
            title_date_location: {
                title: eventData.title || existingEvent.title,
                date: new Date(eventData.date || existingEvent.date),
                location: eventData.location || existingEvent.location
            }
        }
    });

    if(duplicatedEvent && duplicatedEvent.id !== id) {
        throw new AppError("An event with these details already exists", 400);
    }

    return await prisma.event.update({
        where: { id },
        data: {
            ...eventData,
            updatedAt: new Date(),
        },
        select: eventSelect
    });
}

export const deleteEvent = async (id: string) => {
    validateEventId(id);

    const existingEvent = await checkEventExists({ id });

    if(!existingEvent) {
        throw new AppError("Event not found", 404);
    }

    try {
        return await prisma.event.delete({
            where: { id },
        });
    } catch (error) {
        if (error instanceof PrismaRuntime.PrismaClientKnownRequestError && error.code === "P2003") {
            throw new AppError("Cannot delete event because bookings are associated with this event", 409);
        }

        throw error;
    }
}

function checkEventExists(where: Prisma.EventWhereUniqueInput, select?: Prisma.EventSelect) {
    return prisma.event.findUnique({
        where,
        select
    });
}
