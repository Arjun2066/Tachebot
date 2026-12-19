import {Router} from "express";
import { signup, login, logout, me } from "../controllers/authController.js";
import {requireAuth} from "../middlewares/auth.js";

const authRouter = Router();

authRouter.post("/signup", signup);
authRouter.post("/login", login);
authRouter.post("/logout", requireAuth, logout);
authRouter.get("/me", requireAuth, me);

export default authRouter;