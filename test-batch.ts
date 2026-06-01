import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { users } from './schema';

const sqlite = new Database(':memory:');
const db = drizzle(sqlite);
console.log('Has batch?', typeof db.batch === 'function');
