import "dotenv/config";
import express, { Request, Response } from 'express';
import cors from "cors";
import connectDB from "./config/db.js";
import authRouter from "./routes/authRoutes.js";
import socialAuthRouter from "./routes/socialAuth.routes.js";
import accountRouter from "./routes/account.routes.js";
import postRouter from "./routes/postRoutes.js";
import activityRouter from "./routes/activityroutes.js";
import { getClerkConfig } from "./config/clerk.js";
import { errorHandler } from "./middlewares/error.middlewares.js";
import { initScheduler } from "./services/schedulerService.js";
import { User } from "./models/User.js";
import dashboardRouter from "./routes/dashboardRoutes.js";
import metaRouter from "./routes/meta.routes.js";

const app = express();
const { frontendOrigin } = getClerkConfig();
app.disable("x-powered-by");
const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
}
// Database connection
await connectDB();
// Identity uniqueness must be enforced before concurrent sign-in requests arrive.
await User.createIndexes();

// Middleware
app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
});
app.use(cors({
    origin(origin, callback) {
        if (!origin || origin === frontendOrigin) callback(null, true);
        else callback(Object.assign(new Error("Origin is not allowed"), { status: 403 }));
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: false,
}));
app.use(express.json({
    limit: "100kb",
    verify: (req, _res, buf) => {
        if (req.url?.startsWith("/api/meta/webhook")) {
            (req as Request & { rawBody?: Buffer }).rawBody = buf;
        }
    },
}));

app.get('/', (_req: Request, res: Response) => {
    res.type("text").send("Server is Live!");
});

app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/oauth", socialAuthRouter);
app.use("/api/accounts", accountRouter);
app.use("/api/posts", postRouter);
app.use("/api/activity", activityRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/meta", metaRouter);

//Initialize Scheduler
initScheduler()

// global error handler
app.use(errorHandler);

const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : undefined;
app.listen({ port, host }, () => {
    console.log(`Server is running at http://localhost:${port}`);
});
