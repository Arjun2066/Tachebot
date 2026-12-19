import jwt from "jsonwebtoken";
import{ User } from "../models/user.js";

export async function requireAuth(req, res, next) {

    try{
        const token = req.cookies?.token;

        if(!token){
            return res.status(401).json({error : "Unauthorized. No token provided."});
        }
    

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if(!decoded){
        return res.status(401).json({error : "Unauthorized. Invalid token."});
    }

    const user  = await User.findById(decoded.id).select("-passwordHash").lean();

    if(!user){
        return res.status(404).json({error : "User not found."});
    }

    req.user = user;
    next();
}catch(err){
    return res.json({error : "Unauthorized. Invalid token."});
}
}