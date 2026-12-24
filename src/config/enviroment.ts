import "dotenv/config";

export const env = {
  PORT: process.env.PORT as string,
  CONNECTION_STRING: process.env.CONNECTION_STRING as string,
  JWT_SECRET: process.env.JWT_SECRET as string,
  CLIENT_URL: process.env.CLIENT_URL,
  DEFAULT_ADMIN_NAME: process.env.DEFAULT_ADMIN_NAME,
  DEFAULT_ADMIN_EMAIL: process.env.DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD: process.env.DEFAULT_ADMIN_PASSWORD,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_EMBEDDING_MODEL: process.env.GEMINI_EMBEDDING_MODEL,
  GEMINI_EMBEDDING_DIMENSIONS: parseInt(process.env.GEMINI_EMBEDDING_DIMENSIONS || "768", 10),
  GEMINI_TIMEOUT_MS: parseInt(process.env.GEMINI_TIMEOUT_MS || "10000", 10),
};

if (!env.CONNECTION_STRING) {
  throw new Error("CONNECTION_STRING is not defined in the environment variables.");
}