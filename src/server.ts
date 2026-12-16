import app from "./app";
import { env } from "./config/enviroment.js";
import { seedDefaultAdmin } from "./seeders/admin.seeder.js";

const PORT = env.PORT;

const startServer = async (): Promise<void> => {
    await seedDefaultAdmin();
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}.`);
    });
};

startServer().catch((error: unknown) => {
    console.error("Failed to initialize the server.", error);
    process.exitCode = 1;
});