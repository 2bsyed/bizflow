import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      {
        status: 'degraded',
        supabase: 'unconfigured',
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.getSession();

    return NextResponse.json({
      status: error ? 'degraded' : 'ok',
      supabase: error ? 'error' : 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: 'error',
        supabase: 'unreachable',
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
