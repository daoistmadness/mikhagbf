import { D1Database, ExecutionContext } from '@cloudflare/workers-types';
import type { AuthUser } from '$lib/server/auth';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			user: AuthUser | null;
		}
		// interface PageData {}
		// interface PageState {}
		interface Platform {
			env: {
				DB: D1Database;
				ADMIN_USER_ID?: string;
			};
			context: ExecutionContext;
			caches: CacheStorage;
		}
	}
}

export {};
