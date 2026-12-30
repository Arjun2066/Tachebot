import {Router} from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {getDashboardStats, listTasks, getTask, createTask, deleteTask, cancelTask} from '../controllers/taskController.js';


const taskRouter = Router();

taskRouter.use(requireAuth);

taskRouter.get('/dashboard', getDashboardStats);
taskRouter.get('/', listTasks);
taskRouter.get('/:Id', getTask);
taskRouter.post('/', createTask);
taskRouter.delete('/:Id', deleteTask);
taskRouter.post('/:Id/cancel', cancelTask);
taskRouter.post('/:Id/retry', createTask);

export default taskRouter;