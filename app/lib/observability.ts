export type StructuredLogFields = Record<string, string | number | boolean | null | undefined>;

export { inferStage } from './runtime-identity';

export function getRequestId(request: Request) {
  return request.headers.get('CF-Ray') ?? request.headers.get('X-Request-ID') ?? crypto.randomUUID();
}

export function logStructuredEvent(event: string, fields: StructuredLogFields = {}) {
  console.error(JSON.stringify({ event, ...fields }));
}
