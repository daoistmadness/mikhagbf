import { json } from '@sveltejs/kit';

export type ErrorCode =
  | 'GRID_LINKED'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'
  | 'RATE_LIMITED';

export interface ApiErrorBody {
  error: string;
  code: ErrorCode;
  issues?: unknown[];
}

export function apiError(status: number, code: ErrorCode, message: string, issues?: unknown[]) {
  const body: ApiErrorBody = { error: message, code };
  if (issues) body.issues = issues;
  return json(body, { status });
}

export function apiOk<T>(data: T, status = 200) {
  return json(data, { status });
}
