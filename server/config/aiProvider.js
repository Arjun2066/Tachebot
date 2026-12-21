import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export function getLanguageModel() {

    const apiKey = process.env.OPEN_ROUTER_KEY;

    if(!apiKey){
        console.log("OPEN_ROUTER_KEY not provided");
    }

    const baseURL = process.env.OPEN_ROUTER_BASEURL;

    const openrouter = createOpenRouter({ apiKey, ...(baseURL ? {baseURL} : {})});

    return openrouter(process.env.OPEN_ROUTER_MODEL_NAME);

}