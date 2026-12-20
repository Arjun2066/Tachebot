import { Router } from "express";
import { requireAuth } from "../middlewares/auth";
import { deleteFile, downloadFile, listFiles } from "../controllers/fileController";

const fileRouter = Router();

fileRouter.use(requireAuth);

fileRouter.get("/", listFiles);
fileRouter.get("/:id/download", downloadFile);
fileRouter.delete("/:id", deleteFile);

export default fileRouter;