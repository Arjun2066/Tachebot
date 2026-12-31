import {Router} from "express";
import {requireAuth} from "../middlewares/auth";
import { getOrCreateBotChat, sendMessageToBot ,clearBotChat } from "../controllers/chatController";

const chatRouter = Router();
chatRouter.use(requireAuth);

chatRouter.get("/:botId", getOrCreateBotChat);
chatRouter.post("/:botId/message", sendMessageToBot);
chatRouter.delete("/:botId/clear", clearBotChat);



export default chatRouter;
