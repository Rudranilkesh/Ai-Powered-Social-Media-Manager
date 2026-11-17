import { ErrorRequestHandler } from "express";
import multer from "multer";

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
        next(err);
        return;
    }
    const uploadStatus = err instanceof multer.MulterError ? (err.code === "LIMIT_FILE_SIZE" ? 413 : 400) : undefined;
    const status = [uploadStatus, err?.status, err?.statusCode].find(
        (value) => Number.isInteger(value) && value >= 400 && value <= 599
    ) ?? 500;
    console.error("Request failed", { status, name: err?.name });
    const message = err?.response?.data?.message || err?.message || "Request failed";
    res.status(status).send(status >= 500 ? "Server Error" : message);
};
