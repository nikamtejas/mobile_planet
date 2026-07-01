import multer from 'multer';

// In-memory uploads (streamed onward to Cloudinary / parsed as CSV). 5 MB cap.
export const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
