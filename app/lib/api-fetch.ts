import { createIsomorphicFn } from '@tanstack/react-start';
import { getStartContext } from '@tanstack/start-storage-context';

export type ServerLoaderContext = {
  request?: Request;
};

const getCurrentRequest = createIsomorphicFn()
  .client(() => undefined)
  .server(() => getStartContext({ throwIfNotFound: false })?.request);

export function extractRequestFromContext(serverContext: any): Request | undefined {
  if (!serverContext) return undefined;
  if (serverContext instanceof Request) return serverContext;
  if (serverContext.request instanceof Request) return serverContext.request;
  if (serverContext.context?.request instanceof Request) return serverContext.context.request;
  if (serverContext.context?.additionalContext?.serverContext?.request instanceof Request) {
    return serverContext.context.additionalContext.serverContext.request;
  }
  if (serverContext.additionalContext?.serverContext?.request instanceof Request) {
    return serverContext.additionalContext.serverContext.request;
  }
  if (serverContext.router?.options?.additionalContext?.serverContext?.request instanceof Request) {
    return serverContext.router.options.additionalContext.serverContext.request;
  }
  return undefined;
}

export function resolveLoaderRequest(serverContext?: ServerLoaderContext | any): Request | undefined {
  return extractRequestFromContext(serverContext) ?? getCurrentRequest();
}

export function apiFetch(
  input: string | URL,
  init?: RequestInit,
  serverContext?: ServerLoaderContext | any
) {
  const request = resolveLoaderRequest(serverContext);
  const url = request && typeof input === 'string' && input.startsWith('/')
    ? new URL(input, request.url).toString()
    : input;
  const headers = new Headers(init?.headers);

  if (request && !headers.has('cookie')) {
    const cookie = request.headers.get('cookie');
    if (cookie) headers.set('cookie', cookie);
  }

  return fetch(url, { ...init, headers });
}
