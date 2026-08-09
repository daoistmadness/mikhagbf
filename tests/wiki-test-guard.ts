const realFetch = globalThis.fetch;

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const hostname = new URL(String(input)).hostname;
  if (hostname === 'gbf.wiki') throw new Error('Live gbf.wiki access is forbidden in fixture tests.');
  return realFetch(input, init);
}) as typeof globalThis.fetch;
