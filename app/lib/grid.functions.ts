import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const gridLoaderInput = z.object({
  element: z.string().min(1),
  gridId: z.number().int().positive().optional()
});

export type GridLoaderInput = z.infer<typeof gridLoaderInput>;

export const loadGridList = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./grid-loader-data.server');
  return loader.loadGridListForAuthenticatedUser(await loader.requireGridAuth());
});

export const loadGridBuilderData = createServerFn({ method: 'GET' })
  .validator(gridLoaderInput)
  .handler(async ({ data }) => {
    const loader = await import('./grid-loader-data.server');
    return loader.loadGridBuilderDataForAuthenticatedUser(await loader.requireGridAuth(), data);
  });

export const loadGridBuilderInventory = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./grid-loader-data.server');
  return loader.loadGridBuilderInventoryForAuthenticatedUser(await loader.requireGridAuth());
});
