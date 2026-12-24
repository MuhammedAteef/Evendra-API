import pino from "pino";

export const logger = pino({
    level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info"),
    base: { service: "evendra-api" },
    redact: {
        paths: ["apiKey", "GEMINI_API_KEY", "password", "token", "req.headers.cookie"],
        censor: "[REDACTED]",
    },
});
