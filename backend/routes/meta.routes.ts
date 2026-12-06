import express from "express";
import {
    disconnectMeta,
    getFacebookPageInsights,
    getInstagramAccountInsights,
    getMetaAuthUrl,
    getMetaStatus,
    handleMetaCallback,
    receiveMetaWebhook,
    verifyMetaWebhook,
} from "../controllers/meta.controller.js";
import { protect } from "../middlewares/auth.middlewares.js";
import { limitSocialRequests } from "../middlewares/providerLimits.js";

const metaRouter = express.Router();

metaRouter.get("/oauth/url", protect, limitSocialRequests, getMetaAuthUrl);
metaRouter.get("/oauth/callback", handleMetaCallback);
metaRouter.get("/webhook", verifyMetaWebhook);
metaRouter.post("/webhook", receiveMetaWebhook);
metaRouter.get("/status", protect, limitSocialRequests, getMetaStatus);
metaRouter.delete("/disconnect", protect, limitSocialRequests, disconnectMeta);
metaRouter.get("/insights/facebook/:pageId", protect, limitSocialRequests, getFacebookPageInsights);
metaRouter.get("/insights/instagram", protect, limitSocialRequests, getInstagramAccountInsights);
metaRouter.get("/insights/instagram/:igAccountId", protect, limitSocialRequests, getInstagramAccountInsights);

export default metaRouter;
