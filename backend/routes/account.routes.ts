import express from "express";
import { addAccount, disconnectAccount, getAccounts } from "../controllers/account.Controller.js";
import { protect } from "../middlewares/auth.middlewares.js";

const accountRouter = express.Router();

accountRouter.get("/", protect, getAccounts);
accountRouter.post("/", protect, addAccount);
accountRouter.delete("/:id", protect, disconnectAccount);

export default accountRouter;
