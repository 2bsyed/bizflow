import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AuthorizationError } from '@/lib/auth/context';

export function handleApiError(error: unknown) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: 'Validation failed',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }
  if (error instanceof Error) {
    const safeMsg =
      error.message.includes('duplicate key') || error.message.includes('unique constraint')
        ? 'A record with this identifier already exists'
        : error.message;
    const status = safeMsg.toLowerCase().includes('permission denied') ? 403 : 400;
    return NextResponse.json({ error: safeMsg }, { status });
  }
  return NextResponse.json({ error: 'An unexpected error occurred' }, { status: 500 });
}
