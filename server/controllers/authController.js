import {User} from "../models/user.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";


export async function signup(req, res){

    const {name , email, password} = req.body;

    if(await User.exists({email})){
        return res.status(409).json({error : "User with this email already exists."});
    }
    
    if(!password || password.length < 6){
        return res.status(400).json({error : "Password must be at least 6 characters long."});
    }
    
    const passwordHash = await bcrypt.hash(password, 10);

    const user  = await User.create({name, email, passwordHash});
    const token = jwt.sign({id : user._id}, process.env.JWT_SECRET, {expiresIn : "7d"});

    res.cookie("token", token, {
        httpOnly : true,
        secure : process.env.NODE_ENV === "production",
        sameSite : "lax",
        maxAge :  7 * 24 * 60 * 60 * 1000
    });

    res.json({message : "User registered successfully.", user : {id : user._id, name : user.name, email : user.email},token:token});
}

export async function login(req, res){
    
      const {email, password} = req.body;

    const user = await User.findOne({email});
    if(!user){
        return res.status(404).json({error : "User not found."});
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if(!isMatch){
        return res.status(401).json({error : "Invalid credentials."});
    }

    const token = jwt.sign({id : user._id}, process.env.JWT_SECRET, {expiresIn : "7d"});

    res.cookie("token", token, {
        httpOnly : true,
        secure : process.env.NODE_ENV === "production",
        sameSite : "lax",
        maxAge :  7 * 24 * 60 * 60 * 1000
    });

    res.json({message : "User logged in successfully.", user : {id : user._id, name : user.name, email : user.email},token:token});
}

  
export async function logout(_req, res){
    res.clearCookie("token", {
        httpOnly : true,
        secure : process.env.NODE_ENV === "production",
        sameSite : "lax",
        path : "/"
    });
    res.json({message : "User logged out successfully."});
}

export async function me(req, res){
    const { _id:id, name, email, createdAt, updatedAt } = req.user;
    res.json({user : {id, name, email, createdAt, updatedAt}});
}