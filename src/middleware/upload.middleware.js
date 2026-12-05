import multer from "multer";
import { MAX_FILE_SIZE_BYTES } from "../utils/fileValidation.js";

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

export function handleSingleDocumentUpload(req, res, next) {
  const middleware = upload.single("file");
  middleware(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        const sizeErr = new Error("Uploaded file exceeds the 10 MB maximum size limit.");
        sizeErr.statusCode = 413;
        return next(sizeErr);
      }
      const badReq = new Error(`File upload error: ${err.message}`);
      badReq.statusCode = 400;
      return next(badReq);
    }

    return next(err);
  });
}
