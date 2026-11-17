import "dotenv/config";
import express, { Request, Response } from 'express';
import cors from "cors";
import connectDB from "./config/db.js";
import authRouter from "./routes/authRoutes.js";
import socialAuthRouter from "./routes/socialAuth.routes.js";
import accountRouter from "./routes/account.routes.js";
import postRouter from "./routes/postRoutes.js";
import activityRouter from "./routes/activityroutes.js";
import { getRequiredEnv } from "./config/env.js";
import { errorHandler } from "./middlewares/error.middlewares.js";
import { initScheduler } from "./services/schedulerService.js";

const app = express();
if (Buffer.byteLength(getRequiredEnv("JWT_SECRET"), "utf8") < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes");
}
const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
}
// Database connection
await connectDB();

// Middleware
app.use(cors())
app.use(express.json());

app.get('/', (_req: Request, res: Response) => {
    res.send('Server is Live!');
});

app.use("/api/auth", authRouter);
app.use("/api/oauth", socialAuthRouter);
app.use("/api/accounts", accountRouter);
app.use("/api/posts", postRouter);
app.use("/api/activity", activityRouter);

//Initialize Scheduler
initScheduler()

// global error handler
app.use(errorHandler);

app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
});
