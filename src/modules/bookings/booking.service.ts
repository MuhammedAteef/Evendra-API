import prisma from "../../config/database.js";
import { AppError } from "../../utils/AppError.js";
import { validateBookingEventId, validateBookingId, validateBookingUserId, type CreateBookingInput, type UpdateBookingInput } from "./booking.validation.js";
import { scheduleUserEmbeddingRefresh } from "../recommendations/embedding.service.js";
import { invalidateUserRecommendationCache } from "../recommendations/recommendation.service.js";

const bookingSelect = {
    id: true,
    userId: true,
    eventId: true,
    createdAt: true,
    updatedAt: true,
} as const;

export const getBookings = async (pageSize: number = 6, pageNumber: number = 1) => {
    return await prisma.booking.findMany({
        take: pageSize,
        skip: (pageNumber - 1) * pageSize,
        select: bookingSelect,
        orderBy: {
            createdAt: "desc",
        },
    });
};

export const getBookingById = async (id: string) => {
    validateBookingId(id);

    const booking = await prisma.booking.findUnique({
        where: { id },
        select: bookingSelect,
    });

    if (!booking) {
        throw new AppError("Booking not found", 404);
    }

    return booking;
};

export const getBookingsByUserId = async (userId: string, pageSize: number = 6, pageNumber: number = 1) => {
    validateBookingUserId(userId);

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            bookings: {
                take: pageSize,
                skip: (pageNumber - 1) * pageSize,
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    userId: true,
                    eventId: true,
                    createdAt: true,
                    updatedAt: true,
                    event: {
                        select: {
                            id: true,
                            title: true,
                            description: true,
                            date: true,
                            location: true,
                            isActive: true,
                        },
                    },
                },
            },
        },
    });

    if (!user) {
        throw new AppError("User not found", 404);
    }

    return user.bookings;
};

export const getBookingsByEventId = async (eventId: string, pageSize: number = 6, pageNumber: number = 1) => {
    validateBookingEventId(eventId);

    const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: {
            bookings: {
                take: pageSize,
                skip: (pageNumber - 1) * pageSize,
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    userId: true,
                    eventId: true,
                    createdAt: true,
                    updatedAt: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            isActive: true,
                            createdAt: true,
                        },
                    },
                },
            },
        },
    });

    if (!event) {
        throw new AppError("Event not found", 404);
    }

    return event.bookings;
};

export const createBooking = async (data: CreateBookingInput) => {
    return await prisma.$transaction(async (tx) => {
        const [user, event] = await Promise.all([
            tx.user.findUnique({ where: { id: data.userId }, select: { id: true } }),
            tx.event.findUnique({ where: { id: data.eventId }, select: { id: true } }),
        ]);

        if (!user) {
            throw new AppError("User not found", 404);
        }

        if (!event) {
            throw new AppError("Event not found", 404);
        }

        const existingBooking = await tx.booking.findFirst({
            where: {
                userId: data.userId,
                eventId: data.eventId,
            },
            select: { id: true },
        });

        if (existingBooking) {
            throw new AppError("User already has a booking for this event", 400);
        }

        const created = await tx.booking.create({
            data,
            select: bookingSelect,
        });

        await tx.recommendationActivity.create({
            data: {
                userId: data.userId,
                eventId: data.eventId,
                activityType: "BOOK",
            },
        });

        return created;
    }).then((booking) => {
        invalidateUserRecommendationCache(data.userId);
        scheduleUserEmbeddingRefresh(data.userId);
        return booking;
    });
};

export const updateBooking = async (id: string, data: UpdateBookingInput) => {
    validateBookingId(id);

    const existingBooking = await prisma.booking.findUnique({
        where: { id },
    });

    if (!existingBooking) {
        throw new AppError("Booking not found", 404);
    }

    const userId = data.userId ?? existingBooking.userId;
    const eventId = data.eventId ?? existingBooking.eventId;

    if (data.userId) {
        const user = await prisma.user.findUnique({
            where: { id: data.userId },
            select: { id: true },
        });
        if (!user) {
            throw new AppError("User not found", 404);
        }
    }

    if (data.eventId) {
        const event = await prisma.event.findUnique({
            where: { id: data.eventId },
            select: { id: true },
        });
        if (!event) {
            throw new AppError("Event not found", 404);
        }
    }

    const duplicateBooking = await prisma.booking.findFirst({
        where: {
            userId,
            eventId,
            id: { not: id },
        },
        select: { id: true },
    });

    if (duplicateBooking) {
        throw new AppError("User already has a booking for this event", 400);
    }

    return await prisma.booking.update({
        where: { id },
        data,
        select: bookingSelect,
    });
};

export const deleteBooking = async (id: string) => {
    validateBookingId(id);

    const existingBooking = await prisma.booking.findUnique({
        where: { id },
        select: { id: true },
    });

    if (!existingBooking) {
        throw new AppError("Booking not found", 404);
    }

    const deleted = await prisma.booking.delete({ where: { id } });

    invalidateUserRecommendationCache(deleted.userId);
    scheduleUserEmbeddingRefresh(deleted.userId);

    return deleted;
};
