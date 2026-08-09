import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/sync')({ loader: () => { throw redirect({ to: '/sync-tool' }); } });
