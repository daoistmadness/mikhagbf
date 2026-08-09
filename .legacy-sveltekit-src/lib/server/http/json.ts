import { apiError } from '$lib/server/api-response';
import * as v from 'valibot';
import type { BaseIssue, BaseSchema, InferOutput } from 'valibot';

type JsonSchema = BaseSchema<unknown, unknown, BaseIssue<unknown>>;

type ParsedJsonBody<TSchema extends JsonSchema> =
  | { ok: true; data: InferOutput<TSchema> }
  | { ok: false; response: Response };

export function jsonBadRequest(error = 'Invalid request body.') {
  return apiError(400, 'VALIDATION_ERROR', error);
}

export async function parseJsonBody<const TSchema extends JsonSchema>(
  request: Request,
  schema: TSchema,
  options?: { emptyBody?: unknown }
): Promise<ParsedJsonBody<TSchema>> {
  const rawBody = await request.text();
  let input: unknown;

  if (!rawBody.trim()) {
    if (!options || !('emptyBody' in options)) {
      return { ok: false, response: jsonBadRequest('Request body must be valid JSON.') };
    }
    input = options.emptyBody;
  } else {
    try {
      input = JSON.parse(rawBody);
    } catch {
      return { ok: false, response: jsonBadRequest('Request body must be valid JSON.') };
    }
  }

  const result = v.safeParse(schema, input);
  if (!result.success) {
    return { ok: false, response: jsonBadRequest() };
  }

  return { ok: true, data: result.output };
}
