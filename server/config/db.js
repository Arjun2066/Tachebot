import mongoose from "mongoose";

export const connectDB = async () => {

    const mongoDbUri = process.env.MONGODB_URI;

    if(!mongoDbUri) {
        console.log("MongoDB URI is not defined in environment variables.");
        process.exit(1);
    }

    try{
        mongoose.connection.on("connected", () => {
            console.log("MongoDB connected successfully.");
        })
        await mongoose.connect(mongoDbUri)
    }catch(err){
        console.error("Error connecting to MongoDB:", err.message);
        process.exit(1);
    }
}