import { json } from '@sveltejs/kit';

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export function serviceOk<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

export function serviceError(status: number, error: string): ServiceResult<never> {
  return { ok: false, status, error };
}

export function respond<T>(result: ServiceResult<T>) {
  return result.ok ? json(result.data) : json({ error: result.error }, { status: result.status });
}
