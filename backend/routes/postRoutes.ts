import { Router } from "express";
import { generatePost, getGenerations, getPosts, schedulePost } from "../controllers/post.controller.js";
import { protect } from "../middlewares/auth.middlewares.js";
import { upload } from "../config/multer.js";
import { createDraft, scheduleDraft, updateDraft } from "../controllers/draft.controller.js";
import { rewriteCaption } from "../controllers/caption.controller.js";
import { getMedia, uploadMedia } from "../controllers/media.controller.js";
import { reschedulePost, retryDestination } from "../controllers/publishing.controller.js";

const postRouter = Router();

postRouter.get("/", protect, getPosts);
postRouter.get("/generations", protect, getGenerations);
postRouter.post("/", protect, upload.single("media"), schedulePost);
postRouter.post("/generate", protect, generatePost);
postRouter.get("/media", protect, getMedia);
postRouter.post("/media", protect, upload.single("media"), uploadMedia);
postRouter.post("/drafts", protect, createDraft);
postRouter.patch("/drafts/:id", protect, updateDraft);
postRouter.post("/drafts/:id/schedule", protect, scheduleDraft);
postRouter.post("/rewrite", protect, rewriteCaption);
postRouter.patch("/:id/schedule", protect, reschedulePost);
postRouter.post("/:id/destinations/:destinationId/retry", protect, retryDestination);

export default postRouter;
