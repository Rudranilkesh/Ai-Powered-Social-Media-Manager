import { Response } from "express";
import mongoose from "mongoose";
import { ZernioApiError } from "@zernio/node";
import zernio from "../config/Zernio.js";
import { AuthRequest } from "../middlewares/auth.middlewares.js";
import { Account } from "../models/Accounts.js";
import { recordActivity } from "../services/activityService.js";

// get all accounts
//get /api/accounts

export const getAccounts = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ message: "Not authorized" });
    return;
  }
  try {
    const accounts = await Account.find({ user: req.user._id }).select("-accessToken -refreshToken");
    res.json(accounts);
  } catch {
    res.status(500).json({ message: "Server Error" });
  }
};

//add account
//post /api/accounts
export const addAccount = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ message: "Not authorized" });
    return;
  }
  res.status(410).json({ message: "Connect accounts through the platform authorization flow, then sync the verified connections." });
};

// disconnect account
// delete /api/accounts/:id
export const disconnectAccount = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ message: "Not authorized" });
    return;
  }
  const accountId = req.params.id;
  if (typeof accountId !== "string" || !mongoose.isObjectIdOrHexString(accountId)) {
    res.status(400).json({ message: "Invalid account ID" });
    return;
  }
  try {
    const account = await Account.findOne({ _id: accountId, user: req.user._id });
    if (!account) {
      res.status(404).json({ message: "Account not found" });
      return;
    }
    if (account.zernioAccountId) {
      try {
        await zernio.accounts.deleteAccount({
          path: { accountId: account.zernioAccountId },
          throwOnError: true,
        });
      } catch (error: unknown) {
        if (!(error instanceof ZernioApiError && error.statusCode === 404)) {
          res.status(502).json({ message: "Unable to disconnect the social account. Please try again." });
          return;
        }
      }
    }
    await Account.deleteOne({ _id: account._id, user: req.user._id });
    await recordActivity(req.user._id, "ACCOUNT_DISCONNECTED", `Disconnected the ${account.platform} account.`);
    res.json({ message: "Account disconnected successfully" });
  } catch {
    res.status(500).json({ message: "Server Error" });
  }
};
