import {Task} from '../models/task.js';

// adding a item to task array
async function pushLatestTaskField(task, field, entry, limit){

    if(task[field].length >= limit) task[field].shift();
    task[field].push(entry);
    await Task.updateOne({_id: task._id}, {$push : {[field] : { $each : [entry], $slice: -limit}}});

}

// progress log entry for task
function appendTaskLog(task, logEntry){

    return pushLatestTaskField(task, "executionLogs",{
        timestamp : new Date(),
        type : logEntry.type,
        toolName : logEntry.toolName || "",
        message : String(logEntry.message || "").slice(0, 1000),
        details : String(logEntry.details || "").slice(0, 4000)
    }, 100 ); 
}


// saving a browser action
function logBrowserActivity(task, activity){
    return pushLatestTaskField(task, "browserActivities",{
        timestamp : new Date(),
        type : activity.type,
        url : activity.url || "",
        title : activity.title || "",
        details : String(activity.details || "").slice(0, 4000)
    }, 60 ); 
}

// Mark a task as failed or cancelled
async function failTask(task, errorMsg, status = "failed"){
    
}

// background task runner
export async function startTaskExecution(){


}