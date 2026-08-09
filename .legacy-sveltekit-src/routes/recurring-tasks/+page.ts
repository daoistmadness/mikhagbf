import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch('/api/recurring-tasks?frequency=all&include_disabled=true');
  return {
    tasks: res.ok ? ((await res.json()) as { data: unknown[] }).data : []
  };
};
