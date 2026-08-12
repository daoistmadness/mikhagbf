import type { ReactNode } from 'react';

function errorMessage(error: unknown) {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return String(error);
}

export function FieldError({ id, errors }: { id: string; errors: readonly unknown[] }) {
  const messages = errors.filter(Boolean).map(errorMessage);
  if (messages.length === 0) return null;

  return (
    <p id={id} className="mt-1 text-xs text-destructive" role="alert">
      {messages.join(' ')}
    </p>
  );
}

export function FormError({ children, id = 'form-error' }: { children: ReactNode; id?: string }) {
  if (!children) return null;
  return <p id={id} className="alert alert-error text-sm" role="alert">{children}</p>;
}

export function FormHint({ children, id }: { children: ReactNode; id: string }) {
  return <p id={id} className="mt-1 text-xs text-muted-foreground">{children}</p>;
}
