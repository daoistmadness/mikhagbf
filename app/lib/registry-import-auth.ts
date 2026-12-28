import { isLoopbackRequest, isSameOriginMutation } from './http';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,512}$/;

export async function isValidRegistryImportBearer(request: Request, configuredToken?: string): Promise<boolean> {
  const authorization = request.headers.get('Authorization');
  const match = authorization && /^Bearer ([A-Za-z0-9_-]{43,512})$/i.exec(authorization);
  if (!match || !configuredToken || !TOKEN_PATTERN.test(configuredToken) || !isSameOriginMutation(request)) return false;
  if (new URL(request.url).protocol !== 'https:' && !isLoopbackRequest(request)) return false;

  const encoder = new TextEncoder();
  const [expected, actual] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(configuredToken)),
    crypto.subtle.digest('SHA-256', encoder.encode(match[1]))
  ]);
  const expectedBytes = new Uint8Array(expected);
  const actualBytes = new Uint8Array(actual);
  let difference = 0;
  for (let index = 0; index < expectedBytes.length; index++) difference |= expectedBytes[index] ^ actualBytes[index];
  return difference === 0;
}
