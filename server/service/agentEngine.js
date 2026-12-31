import {Task} from '../models/task.js';
import {generateText ,stepCount} from 'ai';
import {activeTaskControllers, MAX_TASK_STEPS, FILE_INTENT_REGEX} from '../constants.js';
import {getLanguageModel, buildAgentTools, buildSynthesisPrompt, collectToolFindings} from './agentEngineUtils.js';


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
    
    const completedAt = new Date();
    const durationMs = task.startedAt ? completedAt.getTime() - task.startedAt.getTime() : 0;
    Object.assign(task, {
        status,
        errorMsg : String(errorMsg || "").slice(0, 1000),       
        completedAt,
        durationMs
    });
    await task.updateOne({_id: task._id}, {$set: {status , error: errorMsg, completedAt, durationMs   }});
    await appendTaskLog(task, {type : "error", message : errorMsg});
}

// agent loop
async function finalizeOutput({ model, systemPrompt, userPromptContent, result, toolActivity, tools, signal, onStepLog}){

    let finalContent= result.text || "";
    const wantsFile = FILE_INTENT_REGEX.test(userPromptContent);

    if(finalContent && toolActivity.length > 0){

        try{
            await onStepLog?.({type: "planning", message: "Finalizing output after tool execution..."});
            const findingsText = collectToolFindings(result.steps).slice(-8).join("\n\n").slice(0,14000);

            const synthesisPrompt = buildSynthesisPrompt({systemPrompt, userPromptContent, findingsText, wantsFile});
            const synthesisTools = wantsFile && tools.generate_report ? {generate_report : tools.generate_report} : undefined;

            if(synthesisTools) {
                console.log("[AgentEngine] Using synthesis tools:", synthesisTools);
            }

            const synthesisResult = await generateText({model, system: systemPrompt || undefined, tools: synthesisTools, signal,messages : [{role : "user", content: sysnthesisPrompt}], maxSteps : synthesisTools ? 2 : 1, temperature : 0.4, abortSignal : signal});

            if(synthesisResult.text) finalContent = synthesisResult.text;
        }catch(err){
            console.error("[AgentEngine] Final synthesis error:", err.message);

        }

    }

    if((!finalContent || finalContent === "Task Completed." || finalContent.trim().length < 30) && toolActivity.length > 0){
        const rawFindings = collectToolFindings(result.steps, 1200).slice(-6);

        if(rawFindings.length > 0){
            finalContent = `Task completed. Here are the key findings from the tools executed:\n\n${rawFindings.join("\n\n")}`;
        }
    }

    return finalContent || "Task completed.";
}

async function runUnifiedAgentLoop({ user , bot, systemPrompt ="", messages, signal, taskId = null, maxSteps = 20, onStepLog, onBrowserActivity }){

    const model = getLanguageModel();
    const generatedFiles  = [];
    const toolAtivity = [];
    const ctx  = {user, bot, taskId, signal, browserSession : null, generatedFiles, onBrowserActivity}; 

    const tools = buildAgentTools(ctx);


    try{
        await onStepLog?.({type : "planning", message : "Starting agent execution..."});    
        const result = await generateText({model, system : systemPrompt || undefined, messages, maxSteps, signal, abortSignal : signal, onStepLog : async (stepLog) => {
            await onStepLog?.(stepLog);
        }});

        const finalContent = await finalizeOutput({model, systemPrompt, userPromptContent : messages[messages.length - 1].content, result, toolActivity : toolAtivity, tools : bot.tools || {}, signal, onStepLog});

        return {status : "completed" , finalContent, generatedFiles, toolActivity : toolAtivity };     
    } finally{
        const session =  ctx.browserSession || (await ctx.browserSessionPromise?.catch(() => null));
        
        await session?.close();

    }
}

// save final completed task 
async function completeTask(task , result){


    if(result.generatedFiles?.length) task.gneratedFiles.push(...result.generatedFiles);

    const completedAt = new Date();
    const durationMs = task.startedAt ? completedAt.getTime() - task.startedAt.getTime() : 0;
    
    Object.assign(task, {
        finalResult : result.finalContent || "",
        status : "completed",
        completedAt,
        durationMs
    });

    await Task.updateOne({_id: task._id}, {$set: {status :  "completed" ,finalResult : result.finalContent || "", status : "completed", completedAt, durationMs, generatedFiles : task.generatedFiles || []}});

    await appendTaskLog(task, {type : "info", message : "Task completed successfully."});
}
// background task runner
export async function startTaskExecution(){

    if(activeTaskControllers.has(`${String(userId)}: %{String{taskId)}`)) return;

    await withTaskController(userId, taskId, async (controller) => {
        try{
            const task = await Task.findOne({_id : taskId, userId});


            if(!task) return;

            const [bot, user] = await Promise.all([Bot.findOne({_id : task.botId, userId}), User.findById({_id : userId})]);
            
            if(!bot || !user) {
                await failTask(task, "Assigned bot or user not found.");
                return;
            }

            Object.assign(task, {status : "running", startedAt : new Date(), error: ""});
            await task.save();
            await appendTaskLog(task, {type : "info", message : "Task execution started."});

            const systemPrompt = buildSystemPrompt({bot});
            const result = await runUnifiedAgentLoop({
                user,
                bot,
                systemPrompt,
                messages : [{ role : "user" ,content : `Task Title : ${task.title} \n\nInstructions:\n${task.description}` }],
                signal : controller.signal,
                taskId : task._id,
                maxSteps : MAX_TASK_STEPS,
                onStepLog :  (log) => appendTaskLog(task, log),
                onBrowserActivity : (activity) => logBrowserActivity(task, activity)
            })

            await completeTask(task, result)


        }catch(error){
           
            const task = await Task.findOne({_id : taskId, userId}).catch(() =>  null);

            if(!task) return;

            const {errMsg , status} = resolveTaskAbortError(controller.signal, error);
            await failTask(task, errMsg, status);


        }
    })
}


// AI chat reply using message history
export async function runAIChat({user , bot, chatSession, userMessage}){

    const history = (chatSession.messages || []).map(msg => ({role : msg.role, content : msg.content}));    
    history.push({role : "user", content : userMessage});

    const systemPrompt = await buildSystemPrompt({bot});

    const result = await runUnifiedAgentLoop({ user, bot, systemPrompt, messages : history, signal : null, maxSteps : 10 });    

    return {
         content : result.finalContent || "No response generated." ,
         toolCalls : result.toolActivity || [],
         generatedFiles : result.generatedFiles || []
    }
}