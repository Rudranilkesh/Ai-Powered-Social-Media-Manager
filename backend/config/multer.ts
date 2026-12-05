import multer from "multer";

const storage = multer.memoryStorage();

// https://expressjs.com/en/resources/middleware/multer/#memorystorage
export const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 10 },
    fileFilter: (_req, file, callback) => {
        if ((file.mimetype.startsWith("image/") && file.mimetype !== "image/svg+xml") || file.mimetype.startsWith("video/")) {
            callback(null, true);
            return;
        }
        callback(Object.assign(new Error("Only raster image and video uploads are allowed"), { status: 415 }));
    },
});
