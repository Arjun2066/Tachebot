import { fileFromPath } from "@browserbasehq/sdk";
import chatSession from "../models/chatSession";
import { FileRecord } from "../models/fileRecord";

// load latest chat session for a bot
export async function getOrCreateBotChat(req,res){

    const bot = await Bot.findOne({_id: req.params.botId, userId: req.user._id}).lean();

    if(!bot) return res.status(404).json({error: "Bot not found"});

    let chat = await Chat.findOne({botId: bot._id, userId: req.user._id}).sort({createdAt: -1}).lean();

    let session = await chatSession.findOne({userId: req.user._id, botId: bot._id}).sort({createdAt: -1}).lean();

    if(!session){
        session = await chatSession.create({
            userId: req.user._id,
            botId: bot._id,
            message : [],
            sessionName: `Session-${Date.now()}`,
            createdAt: new Date(),
            updatedAt: new Date()
        });
    }

    res.json({ bot , session });

}

// send a user message to a bot and save the reply
export async function sendMessageToBot(req,res){

    const messageText = req.body.message?.trim();

    if(!messageText) return res.status(400).json({error: "Message text is required"});  

    const bot = await Bot.findOne({_id: req.params.botId, userId: req.user._id}).lean();    

    if(!bot) return res.status(404).json({error: "Bot not found"});

    let session = await chatSession.findOne({ userId:  req.user._id, botId :  botId._id}).sort({updated: -1});

    if(!session) session = await chatSession.create({ userId: req.user._id, botid : bot._id, messages: []});

    const turnResult = await runAiChat({user: req.user, bot, chatSession: session, userMessage: messageText});

    const reply = {
        role : "assistant",
        content : turnResult.content,
        toolCalls: turnResult.toolCalls || [],
        generatedFiles : turnResult.generatedFiles || [],
        timestamp : new Date()
    }

    session.messages.push({role: "user", content: messageText, timestamp: new Date()});

    if(session.messages.length > 100) session.messages =  session.messages.slice(-100); // keep only the last 100 messages
    await session.save();
}

//clear the chat history for a bot
export async function clearBotChat(req,res){

    await Promise.all([ChatSession.deleteMany({botId: req.params.botId, userId: req.user._id}), FileRecord.deleteMany({botId: req.params.botId, userId: req.user._id, taskId: null})]);

    res.json({message: "Chat history cleared"});    
}