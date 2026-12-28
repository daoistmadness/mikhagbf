import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const publicSetupGuideInput = z.object({
  slug: z.string().trim().min(1)
});

export const loadPublicSetupGuides = createServerFn({ method: 'GET' }).handler(async () => {
  const loader = await import('./setup-guide-data.server');
  return loader.loadPublicSetupGuides();
});

export const loadPublicSetupGuide = createServerFn({ method: 'GET' })
  .validator(publicSetupGuideInput)
  .handler(async ({ data }) => {
    const loader = await import('./setup-guide-data.server');
    return loader.loadPublicSetupGuide(data.slug);
  });
