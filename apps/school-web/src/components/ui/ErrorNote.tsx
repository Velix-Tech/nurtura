import { AlertTriangle } from 'lucide-react';

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-bad">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      {error instanceof Error ? error.message : 'Something went wrong. Please try again.'}
    </p>
  );
}
