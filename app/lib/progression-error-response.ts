import { apiError } from './api-response';
import { ProgressionServiceError } from './services/progression';

export function progressionErrorResponse(error: unknown, resource: string) {
  if (error instanceof ProgressionServiceError) return apiError(404, 'NOT_FOUND', error.message);
  console.error(`[${resource}] request failed`, error);
  return apiError(500, 'INTERNAL_ERROR', `${resource} request failed.`);
}
