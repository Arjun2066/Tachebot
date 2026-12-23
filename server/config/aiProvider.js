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

// connect to image generation model
export function getImageModel(){
    const apiKey = process.env.OPEN_ROUTER_KEY;

    if(!apiKey){
        console.log("OPEN_ROUTER_KEY not provided");
    }

    const baseURL = process.env.OPEN_ROUTER_BASEURL;

    const openrouter = createOpenRouter({ apiKey, ...(baseURL ? {baseURL} : {})});

    return openrouter.imageModel(process.env.OPEN_ROUTER_IMAGE_MODEL_NAME);
}