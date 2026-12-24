import bcrypt from "bcryptjs";
import { Prisma as PrismaRuntime } from "../../generated/prisma/client.js";
import prisma from "../../config/database.js";
import { AppError } from "../../utils/AppError.js";
import { createSessionToken, hashSessionToken, SESSION_DURATION_MS } from "../../utils/session.js";
import type { AttendeeRegistrationInput, LoginInput, OrganizerRegistrationInput } from "./auth.validation.js";

const safeUserSelect = {
    id: true,
    name: true,
    email: true,
    role: true,
    createdAt: true,
} as const;

export const registerAttendee = async (data: AttendeeRegistrationInput) => {

    const existingUser = await prisma.user.findUnique({
        where: { email: data.email },
        select: { id: true },
    });

    if (existingUser) {
        throw new AppError("Email is already registered", 409);
    }

    try {
        return await prisma.user.create({
            data: {
                name: data.name,
                email: data.email,
                password: await bcrypt.hash(data.password, 12),
                role: "ATTENDEE",
                interests: data.interests
            },
            select: safeUserSelect,
        });
    } catch (error) {
        throw error;
    }
};

export const registerOrganizer = async (data: OrganizerRegistrationInput) => {
    const hashedPassword = await bcrypt.hash(data.password, 12);

    try {
        return await prisma.$transaction(async (transaction) => {

            const existingUser = await transaction.user.findUnique({
                where: { email: data.email },
                select: { id: true },
            });
            if (existingUser) {
                throw new AppError("Email is already registered", 409);
            }

            const user = await transaction.user.create({
                data: {
                    name: data.name,
                    email: data.email,
                    password: hashedPassword,
                    role: "ORGANIZER",
                },
                select: safeUserSelect,
            });

            const organizer = await transaction.organizer.create({
                data: {
                    userId: user.id,
                    organizationName: data.organizationName,
                    phone: data.phone,
                    description: data.description,
                    website: data.website,
                },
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

            return { user, organizer };
        });
    } catch (error) {
        throw error;
    }
};

export const login = async (data: LoginInput) => {

    const user = await prisma.user.findUnique({
        where: { email: data.email },
        select: {
            id: true,
            name: true,
            email: true,
            password: true,
            role: true,
            isActive: true,
        },
    });

    if (!user || !user.isActive || !(await bcrypt.compare(data.password, user.password))) {
        throw new AppError("Invalid email or password", 401);
    }

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await prisma.session.create({
        data: {
            tokenHash: hashSessionToken(token),
            userId: user.id,
            expiresAt,
        },
    });

    return {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
};

export const logout = async (token: string | undefined) => {
    if (token) {
        await prisma.session.deleteMany({
            where: { tokenHash: hashSessionToken(token) },
        });
    }
};
