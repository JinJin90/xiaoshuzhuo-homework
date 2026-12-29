import { HomeworkDatabase } from '../../src/data/database';
import {
  DexieTaskRepository,
  type RepositoryDependencies,
} from '../../src/data/taskRepository';

const openDatabases: Array<{ name: string; database: HomeworkDatabase }> = [];

export function createTestRepository(dependencies: RepositoryDependencies = {}) {
  const name = `homework-component-test-${crypto.randomUUID()}`;
  const database = new HomeworkDatabase({ name });
  const repository = new DexieTaskRepository(database, dependencies);
  openDatabases.push({ name, database });

  return { database, repository };
}

export async function cleanupTestDatabases(): Promise<void> {
  const databases = openDatabases.splice(0);

  for (const { database } of databases) {
    database.close();
  }

  for (const { name } of databases) {
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  }
}

