import { Bot } from "../models/bot.js";
import { chatSession } from "../models/chatSession.js";


// list bots
export async function listBots(req, res){
    res.json({bots : (await Bot.find({userId: req.user._id})).toSorted({createdAt: -1}).lean()})
}

export async function getBot(req, res){

    const bot = await Bot.findOne({_id: req.params.id, userId: req.user._id}).lean();

    if(!bot) return res.status(404).json({ error : "Bot not found." });
    res.json({bot});

}


export async function createBot(req, res){
    
    const {userId, ...body} = req.body;
    const bot = await Bot.create({userId : req.user._id, ...body})
    res.json({ bot });

}

export async function deleteBot(req, res){
    
    await chatSession.deleteMany({botId: req.params.id, userId: req.user._id});

    const deleted = await Bot.findOneAndDelete({_id: req.params.id, userId: req.user._id})

    if(!deleted) return res.status(404).json({ error : "Bot not found"});

    res.json({ ok : true });

}