import express from "express";
import helmet from "helmet";
import healthRoutes from "./routes/health.routes.js";
import { createDocumentRouter } from "./routes/document.routes.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";

export function createApp(options = {}) {
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", healthRoutes);
  app.use("/api", createDocumentRouter(options));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
