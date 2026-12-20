import { getMimeType, sanitizeFilenameWithExtension } from "../data/assets.js";
import { FileRecord } from "../models/fileRecord.js";

// to read binary file
export async function readPrivateFile(fileRecord){

    if(!fileRecord) throw new Error("File record is required.");

    if(fileRecord.data && Buffer.isBuffer(fileRecord.data)) return fileRecord.data;

    const doc  = await FileRecord.findById(fileRecord._id).select("+data");

    if(!doc?.data) throw new Error("file content not found in database.");
    return doc.data;

}

// delete a file record
export async function deletePrivateFile(fileRecord) {
    if(!fileRecord) return;

    await fileRecord.deleteOne({_id : fileRecord._id})

}

//store a file
export async function savePrivateFile({userId, taskId= null, botId = null ,originalName, buffer, mimeType, format}){

    if(!buffer || !Buffer.isBuffer(buffer)){
        throw new Error("A valid file buffer is required.")
    }

    const { safeName , format: resolvedFormat } = sanitizeFilenameWithExtension(originalName, format || "txt");

    return FileRecord.create({
        userId,
        taskId,
        botId,
        originName  : safeName,
        mimeType : mimeType || getMimeType(safeName),
        format : resolvedFormat,
        size : buffer.length,
        data:  buffer
    })
}