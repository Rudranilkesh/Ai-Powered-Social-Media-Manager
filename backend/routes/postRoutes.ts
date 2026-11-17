import { Router } from "express";
import { generatePost, getGenerations, getPosts, schedulePost } from "../controllers/post.controller.js";
import { protect } from "../middlewares/auth.middlewares.js";
import { upload } from "../config/multer.js";

const postRouter = Router();

postRouter.get("/", protect, getPosts);
postRouter.get("/generations", protect, getGenerations);
postRouter.post("/", protect, upload.single("media"), schedulePost);
postRouter.post("/generate", protect, generatePost);

export default postRouter;
