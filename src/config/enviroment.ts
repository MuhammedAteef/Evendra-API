import "dotenv/config";

export const env = {
  PORT: process.env.PORT as string,
  CONNECTION_STRING: process.env.CONNECTION_STRING as string,
  JWT_SECRET: process.env.JWT_SECRET as string,
  CLIENT_URL: process.env.CLIENT_URL,
  DEFAULT_ADMIN_NAME: process.env.DEFAULT_ADMIN_NAME,
  DEFAULT_ADMIN_EMAIL: process.env.DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD: process.env.DEFAULT_ADMIN_PASSWORD,
};

if(!env.CONNECTION_STRING){
    throw new Error("CONNECTION_STRING is not defined in the environment variables.");
}