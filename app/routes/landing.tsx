import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/landing')({
  loader: ({ location }) => {
    const query = location.searchStr ? `?${location.searchStr}` : '';
    throw redirect({ href: `/${query}`, statusCode: 308 });
  }
});
