import { PrismaClient } from "../generated/prisma/client";
import {PrismaPg} from "@prisma/adapter-pg"
import {env} from "./enviroment.js"

const adapter = new PrismaPg({
  connectionString: env.CONNECTION_STRING,
});

const prisma = new PrismaClient({
  adapter,
});

export default prisma;
