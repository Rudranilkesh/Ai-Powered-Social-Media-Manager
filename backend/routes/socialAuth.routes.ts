import express from "express";
import { generateAuthUrl,syncAccounts } from "../controllers/socialAuth.controller.js";
import { protect } from "../middlewares/auth.middlewares.js";
import { limitSocialRequests } from "../middlewares/providerLimits.js";

const socialAuthRouter = express.Router();

socialAuthRouter.get('/:platform/url', protect, limitSocialRequests, generateAuthUrl)
socialAuthRouter.get('/sync', protect, limitSocialRequests, syncAccounts)

export default socialAuthRouter;
