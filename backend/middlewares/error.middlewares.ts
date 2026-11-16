import { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
        next(err);
        return;
    }
    const status = [err?.status, err?.statusCode].find(
        (value) => Number.isInteger(value) && value >= 400 && value <= 599
    ) ?? 500;
    console.error("Request failed", { status, name: err?.name });
    const message = err?.response?.data?.message || err?.message || "Request failed";
    res.status(status).send(status >= 500 ? "Server Error" : message);
};
