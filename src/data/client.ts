import { HomeworkDatabase } from './database';
import { DexieTaskRepository } from './taskRepository';

export const homeworkDatabase = new HomeworkDatabase();
export const taskRepository = new DexieTaskRepository(homeworkDatabase);

