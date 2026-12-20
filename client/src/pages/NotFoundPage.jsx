import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="font-mono text-sm text-muted">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page doesn't exist</h1>
      <Link to="/" className="mt-6 inline-block text-sm font-medium underline underline-offset-4">
        Back to your monitors
      </Link>
    </div>
  );
}
