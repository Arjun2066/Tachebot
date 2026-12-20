import mongoose from 'mongoose';

const toolCallActivitySchema  = new mongoose.Schema({

    toolName : {
        type : String,
        required : true
    },
    summary : {
        type : String,
        default : "",
        maxlength : 1000
    }
},{
    _id : false
})



const chatMessageSchema = new mongoose.Schema({

    role : {
        type : String,
        required : true
    },
    content : {
        type : String,
        required : true
    },
    toolCalls : {
        type :  [toolCallActivitySchema],
        default: []
    },
    generatedFiles : {
        type : [{
            fieldId : {
                type: mongoose.Schema.Types.ObjectId,
                ref : "FileRecord"
            },
            name : String,
            size : Number, 
        }],
        default: [],
    },
        timestamps : {
            type : Date,
            default : Date.now()
        }
    
},{
 _id : true
})


const chatSessionSchema = new mongoose.Schema({

    userId :  {
        type : mongoose.Schema.Types.ObjectId,
        ref : "User",
        required : true,
        index: true
    },

    botid : {
        type : mongoose.Schema.Types.ObjectId,
        ref : "Bot",
        required : true,
        index: true
    },

    messages : {
        type : [chatMessageSchema],
        default : []
    }


},{
    timestamps : true
})

chatSessionSchema.index({ userId : 1, botId : 1, updatedAt: -1 });

export const chatSession = mongoose.model('chatSession',chatSessionSchema);