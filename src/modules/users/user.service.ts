import prisma from "../../config/database.js";
import bcrypt from "bcryptjs";
import { AppError } from "../../utils/AppError.js";
import { validateUserId, type CreateUserInput, type UpdateUserInput } from "./user.validation.js";
import { Prisma } from "../../generated/prisma/browser.js";
import { Prisma as PrismaRuntime } from "../../generated/prisma/client.js";

const userSelect = {
    id: true,
    name: true,
    email: true,
    isActive: true,
    createdAt: true,
} as const;

export const getUsers = async (pageSize: number = 6, pageNumber: number = 1) => {
    return await prisma.user.findMany({
        take: pageSize,
        skip: (pageNumber - 1) * pageSize,
        select: userSelect,
        orderBy: {
            createdAt: "desc",
        },
    });
};

export const getUserById = async (id: string) => {
    validateUserId(id);

    const existingUser = await checkUserExists({ id }, userSelect);

    if(!existingUser) {
        throw new AppError("User not found", 404);
    }

    return existingUser;
};

export const createUser = async (data : CreateUserInput) => {
    const existingUser = await checkUserExists({ email: data.email });

    if(existingUser) {
        throw new AppError("User already exists", 400);
    }

    const hashedPassword = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
        data: {
            name: data.name,
            email: data.email,
            password: hashedPassword,
        },
        select: userSelect,
    });

    return user;
};

export const updateUser = async (id: string, data: UpdateUserInput) => {
    validateUserId(id);
    const existingUser = await checkUserExists({ id }, userSelect);

    if(!existingUser) {
        throw new AppError("User not found", 404);
    }

    return await prisma.user.update({
        where: { id },
        data: {
            ...data,
            updatedAt: new Date(),
        },
        select: userSelect
    });
};

export const deleteUser = async (id: string) => {
    validateUserId(id);
    const existingUser = await checkUserExists({ id });

    if(!existingUser) {
        throw new AppError("User not found", 404);
    }

    try {
        await prisma.user.delete({
            where: { id },
        });
    } catch (error) {
        if (error instanceof PrismaRuntime.PrismaClientKnownRequestError && error.code === "P2003") {
            throw new AppError("Cannot delete user because bookings are associated with this user", 409);
        }

        throw error;
    }
}; 

function checkUserExists(where: Prisma.UserWhereUniqueInput, select?: Prisma.UserSelect) {
    return prisma.user.findUnique({where, ...(select && { select })});
}
