import axios from "axios";
import {buildRequestBody, sanitizeHeaders, validatorUrl, truncateText} from "../utils/httpUtils.js";
import {createBrowserSession, performBrowserSearch, runBrowserSearch} from "./browserService.js";
import {savePrivateFile} from "./storageService.js";
import {tool , generateImage, formatReportContent} from "ai";
import {getImageModel} from "../config/aiProvider.js";
import {mimeType} from "mime-types";
import {z} from "zod";
import {executeHttpRequest} from "./httpService.js";

function runBrowserSearch(ctx , action, fn){
    const run = async () => {
        try{
            if(!ctx.browserSessionPromise){
                ctx.browserSessionPromise = createBrowserSession()
                .then((s) => {
                    ctx.browserSession = s;
                    return s;
                }).catch((err) =>{
                    ctx.browserSessionPromise = null;
                    throw err;
                })
            }
            const session = await ctx.browserSessionPromise;
            const result = await fn(session);
            await ctx.onBrowserActivity?.({
                action,
                url : result.url,
            })
            return result;
        }catch(err){
            return { error:  err.message || "Browser search failed."}
        }
    }

    const next  = (ctx.browserQueue || Promise.resolve()).then(run, run);
    ctx.browserQueue = next;
    return next;
}

// send an http request
async function executeHttpRequest(args, ctx){
    const method = String(args?.method || "GET").toUpperCase();



    if(!["GET", "POST", "PUT", "DELETE", "PATCH"].includes(method)){
        throw new Error(`Unsupported HTTP method: ${method}`);
    }

    // validate URL
    const targetUrl = new URL(validatorUrl(args.url));

    if(args.queryParams && typeof args.queryParams === "object"){
        for(const [key, value] of Object.entries(args.queryParams)){
            if(v !== undefined && v !== null){
                targetUrl.searchParams.set(String(k), String(v));
            }
    }
}

  // strip sensitive headers
  const headers = sanitizeHeaders(args.headers || {});

  const bodyStr = buildRequestBody(method,args.body, headers);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TOOL_TIMEOUT_MS); 

  const abortHandler = () => controller.abort();


  ctx.signal?.addEventListener("abort", abortHandler, {once: true});

  try{

    const response = await axios({
        method,
        url : targetUrl.toString(),
        headers,
        data: bodyStr,
        maxRedirects: 0,
        validStatus: () => true,
        responseType: "text",
        transformResponse: [(d) => d],
        signal: controller.signal
    })

    const data = truncateText(response.data, 12000);

    return {
        status : response.status,
        statusText : response.statusText,
        headers : response.headers,
        data
    }
  }finally{
    clearTimeout(timeoutId);
    ctx.signal?.removeEventListener("abort", abortHandler);

  }
}


// save the report file to mongo db
export async function executeGenerateReport({filename, format, content},ctx){

    const {rawFormat , texContent} = formatReportContent({filename, format, content});

    const buffer =  Buffer.from(texContent, "utf-8");

    const fileRecord = await savePrivateFile({
        userId : ctx.user._id,
        taskId: ctx.task?._id || null,
        botId : ctx.bot?._id || null,
        originalName : filename,
        buffer,
        format : rawFormat,
       
    })

    const fileRef = {
        fileId : fileRecord._id,
        filename : fileRecord.originName,
        format : fileRecord.format,
        size: fileRecord.size,
    }

    ctx.generatedFiles.push(fileRef);
    return fileRecord;
}

// generate an image 
async function executeGenerateImage({prompt, filename ,aspectRatio }, ctx){
    const {image} = await generateImage({

        model :  getImageModel(),
        prompt,
        ...(aspectRatio ? {aspectRatio} : {}),
        abortSignal : ctx.signal,

    })

    const mimeType = image.mediaType || 'image/png';
    const ext = mimeType.split("/")[1]?.replace("jpeg","jpg") || 'png';

    const fileRecord = await savePrivateFile({
        userId : ctx.user._id,
        taskId: ctx.task?._id || null,
        botId : ctx.bot?._id || null,
        originalName : filename || `image-${Date.now()}.${ext}`,
        format:  ext,
        buffer: Buffer.from(image.uint8Array),
        mimeType: mimeType
    })

    const fileRef = {
        fileId : fileRecord._id,
        filename : fileRecord.originName,
        format : fileRecord.format,
        size: fileRecord.size,
    
}

}

export function buildBotToools(ctx){

    const tools = {};
    const enabled = ctx.bot?.enabledTools || {};

    if(enabled.webSearch){
        const curYear = new Date().getFullYear();
        tools.webSearch = tool({
            description : `Search the web for upto date , real time information, articles, companies, or facts using BrowserBase search. When searching for current or latest information,always target the current year (${curYear}). Returns titles, snippets, and source URLs.`,
            inputSchema : z.object({
                query: z.string().describe("The search query"),
                maxResults : z.number().int().min(1).max(10).default(5).describe("number of search results to return (1-10)")

            }),

            execute : async ({ query ,maxResults}) => {
                return performBrowserSearch ({query, maxResults});
            }
        })
    }

    if(enabled.browserAutomation){

        tools.browser_navigate = tool({
            description : "Open a website URL in Browserbase cloud browser and return its title, readable text content, and discovered links.",
            inputSchema : z.object({
                url : z.string().describe("Full http:// or https:// URL to open."),
            }),
            execute : ({ url }) => runBrowserSearch(ctx, "navigate",(s) => browserNavigate(s, url)),
        })

        tools.browser_extract_text = tool({
            description : "Extract readable text content and links from the currently open browser page.",
            inputSchema : z.object({}),
            execute: () => runBrowserSearch(ctx, "extract_text",async (s) =>{
                 const res = await browserExtractText(s); 
                 return {...res , collectedUrls : (res.links || []).map((l) => l.href)}
            })
        })
    }

    if(enabled.apiRequests)
{
    tools.http_request = tool({

        description : "Exxecute an HTTP API request (GET, POST, PUT, DELETE, PATCH) to aN extrnal public API.",
        inputSchema : z.object({
            method : z.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]).default("GET").describe("HTTP method"),
            url : z.string().describe("Target public http:// or https:// URL."),
            headers : z.object({}).optional().describe("Optional HTTP headers as key-value pairs."),
            queryParams : z.object({}).optional().describe("Optional URL query parameters as key-value pairs."),
            body : z.any().optional().describe("Optional request body for POST, PUT, PATCH requests."),
        }),
        execute: (args) => executeHttpReqest(args, ctx),
    })
}

 if(enabled.reportGeneration){

    tools.generate_report = tool({
        description : "Generate and save a downloadable file or report with its original extension (e.g. .ts, .js,.py , .csv , .md) and attach it to the task or chat results.",
        inputSchema : z.object({
            filename : z.string().describe("Filename with original extension (e.g. auth , ts, script.py, report.csv, notes.html)."),
            format : z.string().describe("File format or extension (e.g. txt, md, csv, html, js, py)."),
            content : z.string().describe("The content of the file or report to be generated."),
        }),
        execute: async ({ filename, format, content}) => {
            return executeGenerateReport({filename, format, content}, ctx);

        }
    })
}

   if(enabled.imageGeneration){
    tools.generate_image = tool({
        description : "Generate and save an image based on a text prompt and attach it to the task or chat results.",
        inputSchema : z.object({
            prompt : z.string().describe("Text prompt describing the image to generate."),
            filename : z.string().optional().describe("Optional filename for the generated image (e.g. image.png, picture.jpg)."),
            aspectRatio : z.enum(["1:1", "4:3", "16:9"]).optional().describe("Optional aspect ratio for the generated image."),
        }),
        execute: async ({ prompt, filename, aspectRatio }) => {
            return executeGenerateImage({ prompt, filename, aspectRatio }, ctx);
        }
    })
  }

  return tools;
}
