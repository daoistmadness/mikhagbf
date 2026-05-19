import { json } from '@sveltejs/kit';

export type ErrorCode =
  | 'GRID_LINKED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  error: string;
  code: ErrorCode;
}

export function apiError(status: number, code: ErrorCode, message: string) {
  return json({ error: message, code } satisfies ApiErrorBody, { status });
}

export function apiOk<T>(data: T, status = 200) {
  return json(data, { status });
}
