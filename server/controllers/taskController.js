import {Bot} from '../models/bot.js';
import {Task} from '../models/task.js';
import {User} from '../models/user.js';
import {withTaskController, resolveTaskAbortError, failTask, completeTask, appendTaskLog, logBrowserActivity} from '../service/agentEngine.js';
import {runUnifiedAgentLoop} from '../service/unifiedAgentLoop.js';
import {buildSystemPrompt} from '../service/systemPromptBuilder.js';

// get bot count , task stat and recent activity
export async function getDashboardStats(req, res){

    const userId = req.user._id;

    const [totalBots, statusCounts, recentBots, activeBots, recentTasks]  = await Promise.all([
        Bot.countDocuments({userId}),
        Task.aggregate([
            {$match : {userId}},
            {$group : {_id : "$status", count : {$sum : 1}}} ]),  
             Bot.find({userId}).sort({createdAt : -1}).limit(5).select("_id title status createdAt").lean(),    
             Bot.find({userId }).select("_id title status createdAt").sort({createdAt : -1}).lean(),   
             Task.find({userId}).sort({createdAt : -1}).limit(6).select("-executionLogs-browserActivity").populate("botId, name avatar model").lean()
    ])


    const count = Object.fromEntries(statusCounts.map(item => [item._id, item.count]));

    res.json({
        stats:{
            totalBots,
            taskComleted : count.completed || 0,
            taskRunning : count.running || 0,
            failedTasks : count.failed || 0,
            totalTasks : Object.values(count).reduce((sum, val) => sum + val, 0)    
        },
        recentBots,
        activeBots,
        recentTasks
    
    })
}


// list tasks for current user , filtered by status
export async function listTasks(req, res){

}


// get full details and logs for a single task
export async function getTask(req, res){


}

// create a new task and start running it in the bg
export async function createTask(req, res){


}

// cancel an active or pending task
export async function cancelTask(req, res){

}


//reset a task and its generated files
export async function resetTask(req, res){


}


// delete  a  task and its generated files
export async function deleteTask(req, res){

}