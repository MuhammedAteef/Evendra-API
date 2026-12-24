import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import userRoutes from "./modules/users/user.routes.js";
import eventRoutes from "./modules/events/event.routes.js";
import bookingRoutes from "./modules/bookings/booking.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import organizerRoutes from "./modules/organizers/organizer.routes.js";
import adminRoutes from "./modules/admins/admin.routes.js";
import recommendationRoutes from "./modules/recommendations/recommendation.routes.js";

import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { env } from "./config/enviroment.js";
import { authMiddleware } from "./middlewares/auth.middleware.js";


const app = express();

app.use(cors({ origin: env.CLIENT_URL ? [env.CLIENT_URL] : false, credentials: true }));
app.use(cookieParser());
app.use(express.json());

app.use("/api/users", authMiddleware, userRoutes);
app.use("/api/events", authMiddleware, eventRoutes);
app.use("/api/bookings", authMiddleware, bookingRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/organizers", authMiddleware, organizerRoutes);
app.use("/api/admins", authMiddleware, adminRoutes);
app.use("/api/recommendations", authMiddleware, recommendationRoutes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;