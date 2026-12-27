export type StructuredLogFields = Record<string, string | number | boolean | null | undefined>;
export type StructuredLogLevel = 'info' | 'warn' | 'error';

export { inferStage } from './runtime-identity';

export function getRequestId(request: Request) {
  return request.headers.get('CF-Ray') ?? request.headers.get('X-Request-ID') ?? crypto.randomUUID();
}

export function logStructuredEvent(
  event: string,
  fields: StructuredLogFields = {},
  level: StructuredLogLevel = 'info'
) {
  const payload = JSON.stringify({ level, event, ...fields });
  if (level === 'error') console.error(payload);
  else if (level === 'warn') console.warn(payload);
  else console.info(payload);
}
