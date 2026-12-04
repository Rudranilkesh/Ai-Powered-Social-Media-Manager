import { Router } from "express";
import { generatePost, getGenerations, getPosts, schedulePost } from "../controllers/post.controller.js";
import { protect } from "../middlewares/auth.middlewares.js";
import { limitAiRequests, limitPostWrites, limitSocialRequests } from "../middlewares/providerLimits.js";
import { upload } from "../config/multer.js";
import { createDraft, scheduleDraft, updateDraft } from "../controllers/draft.controller.js";
import { rewriteCaption } from "../controllers/caption.controller.js";
import { getMedia, uploadMedia } from "../controllers/media.controller.js";
import { reschedulePost, retryDestination } from "../controllers/publishing.controller.js";

import { getPostInsights } from "../controllers/postInsights.controller.js";

const postRouter = Router();

postRouter.get("/", protect, getPosts);
postRouter.get("/generations", protect, getGenerations);
postRouter.get("/:id/insights", protect, limitSocialRequests, getPostInsights);
postRouter.post("/", protect, limitPostWrites, upload.single("media"), schedulePost);
postRouter.post("/generate", protect, limitAiRequests, generatePost);
postRouter.get("/media", protect, getMedia);
postRouter.post("/media", protect, limitPostWrites, upload.single("media"), uploadMedia);
postRouter.post("/drafts", protect, createDraft);
postRouter.patch("/drafts/:id", protect, updateDraft);
postRouter.post("/drafts/:id/schedule", protect, limitPostWrites, scheduleDraft);
postRouter.post("/rewrite", protect, limitAiRequests, rewriteCaption);
postRouter.patch("/:id/schedule", protect, limitPostWrites, reschedulePost);
postRouter.post("/:id/destinations/:destinationId/retry", protect, limitPostWrites, retryDestination);

export default postRouter;
