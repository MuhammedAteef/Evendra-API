import "dotenv/config";

export const env = {
  PORT: process.env.PORT as string,
  CONNECTION_STRING: process.env.CONNECTION_STRING as string,
  JWT_SECRET: process.env.JWT_SECRET as string
};

if(!env.CONNECTION_STRING){
    throw new Error("CONNECTION_STRING is not defined in the environment variables.");
}