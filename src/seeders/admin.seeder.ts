import bcrypt from "bcryptjs";
import prisma from "../config/database.js";
import { env } from "../config/enviroment.js";

export const seedDefaultAdmin = async (): Promise<void> => {
    const name = env.DEFAULT_ADMIN_NAME?.trim();
    const email = env.DEFAULT_ADMIN_EMAIL?.trim();
    const password = env.DEFAULT_ADMIN_PASSWORD;

    if (!name || !email || !password) {
        throw new Error("No admin account exists. Set DEFAULT_ADMIN_NAME, DEFAULT_ADMIN_EMAIL, and DEFAULT_ADMIN_PASSWORD to bootstrap one.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const existingAdmin = await prisma.user.upsert({
        where: { email },
        create: {
            name,
            email,
            password: hashedPassword,
            role: "ADMIN",
        },
        update: {},
        select: { id: true, role: true },
    });
};
