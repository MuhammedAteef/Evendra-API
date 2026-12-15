import type { Request, Response, NextFunction } from "express";
import * as userService from "./user.service";

export const getUsers = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const pageSize = parseInt(req.query.pageSize as string) || undefined;
        const pageNumber = parseInt(req.query.pageNumber as string) || undefined;

        const users = await userService.getUsers(pageSize, pageNumber);

        res.status(200).json({ success: true, data: users });
    } catch (error) {
        next(error);
    }
};

export const getUserById = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const user = await userService.getUserById(id);

        res.status(200).json({ success: true, data: user });
    } catch (error) {
        next(error);
    }
};

export const createUser = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const user = await userService.createUser(req.body);

        res.status(201).json({ success: true, message: "User created successfully", data: user });
    } catch (error) {
        next(error);
    }
};

export const updateUser = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const user = await userService.updateUser(id, req.body);

        res.status(200).json({ success: true,message: "User updated successfully", data: user });
    } catch (error) {
        next(error);
    }
};

export const deleteUser = async (req: Request, res: Response, next: NextFunction ): Promise<void> => {
    try {
        const { id } = req.params as { id: string };
        const user = await userService.deleteUser(id);

        res.status(200).json({ success: true, message: "User deleted successfully"});
    } catch (error) {
        next(error);
    }
};

