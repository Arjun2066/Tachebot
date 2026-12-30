import {Bot} from '../models/bot.js';
import {Task} from '../models/task.js';
import {User} from '../models/user.js';
import { startTaskExecution, withTaskController, resolveTaskAbortError, failTask, completeTask, appendTaskLog, logBrowserActivity} from '../service/agentEngine.js';
import {runUnifiedAgentLoop} from '../service/unifiedAgentLoop.js';
import {buildSystemPrompt} from '../service/systemPromptBuilder.js';
import {ACTIVE_TASK_STATUSES} from '../constants.js';
import {hasTaskCapacity} from '../service/taskCapacity.js';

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

    const filter = {userId : req.user._id};
    const {status} = req.query;

    if(status && status !== "all"){
        filter.status = status === "running" ? { $in : ACTIVE_TASK_STATUSES} : status;
    }

    const tasks = await Task.find(filteR).sot({created : -1}).lean(100).select("-executionLogs-browserActivity").populate("botId", "name avatar model");
    res.json({tasks})


}


// get full details and logs for a single task
export async function getTask(req, res){

    const task = await Task.findOne({_id : req.params.taskId, userId : req.user._id}).lean().populate("botId", "name avatar model enabled tools");

    if(!task) return res.status(404).json({error : "Task not found"});

    res.json({task})


}

// create a new task and start running it in the bg
export async function createTask(req, res){

    const {botId, title, description} = req.body;

    if(!botId || !title || !description) return res.status(400).json({error : "botId and title are required"});

    const bot = await Bot.findOne({_id : botId, userId : req.user._id});

    if(!bot) return res.status(404).json({error : "Bot not found"});

    if(!hasTaskCapacity(req.user._id)) return res.status(403).json({error : "Task limit reached. Please upgrade your plan or complete existing tasks."});   

    const task = await Task.create({
        userId : req.user._id,
        botId : bot._id,
        title : title || description.slice(0,70),
        description,
        status: "pending",
        executionLogs : [{ timestamps : new Date(), type: "created",message : `task created and assigned to ${bot.name}` }]
    });

    setImmediate(() => startTaskExecution(task._id, req.user._id).catch(()=> {}));
    const populated = await Task.findById(task._id).populate("botId", "name avatar model enabled tools").lean();
    res.status(201).json({task : populated})

}

// cancel an active or pending task
export async function cancelTask(req, res){

    const task = await Task.findOne({_id : req.params.taskId, userId : req.user._id});

    if(!task) return res.status(404).json({error : "Task not found"});
    if(ACTIVE_TASK_STATUSES.includes(task.status)) return res.status(400).json({error : "Task cannot be cancelled"});

    if(!cancelRunningTask(req.user._id, task._id)) {
        task.status  = "cancelled";
        task.completedAt = new Date();
        task.executionLogs.push({ timestamps : new Date(), type: "cancelled", message : "task cancelled by user" });
    }

    await task.save();
    res.json({ ok: true, message : "Task cancelled successfully"})
}


//reset a task and its generated files
export async function retryTask(req, res){

    const oldTask  = await Task.findOne({_id : req.params.taskId, userId : req.user._id});
    if(!oldTask) return res.status(404).json({error : "Task not found"});

    if(!hasTaskCapacity(req.user._id)) return res.status(403).json({error : "Task limit reached. Please upgrade your plan or complete existing tasks."});

    Object.assign(oldTask, {
        status: "pending",
        error: "",
        finalResult : "",
        startedAt : null,
        completedAt : null,
        duration: 0,

    })

    oldTask.executionLogs.push({ timestamps : new Date(), type: "created", message : "task reset by user" });

    await oldTask.save();
    setImmediate(() => startTaskExecution(oldTask._id, req.user._id).catch(()=> {}));

    res.json({ok : true, message : "Task reset successfully", task : oldTask}) ;

}


// delete  a  task and its generated files
export async function deleteTask(req, res){

    const task = await Task.findOne({_id : req.params.taskId, userId : req.user._id});

    if(!task) return res.status(404).json({error : "Task not found"});

    if(task.status === "running") cancelRunningTasks(req.user._id, task._id);

    await Promise.all([FileRecord.deleteMany({taskId : task._id, userId : req.user._id}), task.deleteOne({_id: task._id})]);

    res.json({ok : true, message : "Task deleted successfully"});

}