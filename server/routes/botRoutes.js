import { Router } from "express";
import { createBot, deleteBot, getBot, listBots } from "../controllers/botController.js";
import { get } from "mongoose";
import { requireAuth } from "../middlewares/auth.js";

const botRouter = Router();

botRouter.use(requireAuth);

botRouter.get("/", listBots);
botRouter.post("/", createBot);
botRouter.get("/:id", getBot);
botRouter.delete("/:id", deleteBot);

export default botRouter;

