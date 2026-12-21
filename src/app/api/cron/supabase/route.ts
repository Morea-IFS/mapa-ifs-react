import { timingSafeEqual } from 'node:crypto';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const received = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

async function checkDatabase(url: string | undefined, key: string | undefined): Promise<boolean> {
  if (!url || !key) return false;

  try {
    const response = await fetch(new URL('/rest/v1/rpc/mero_database_health', url), {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: '{}',
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return false;
    const observedAt: unknown = await response.json();
    return typeof observedAt === 'string' && Number.isFinite(Date.parse(observedAt));
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  if (!isAuthorized(request)) return new Response(null, { status: 401, headers });

  const [grade, original] = await Promise.all([
    checkDatabase(process.env.NEXT_PUBLIC_MERO_AUTH_URL, process.env.NEXT_PUBLIC_MERO_AUTH_PUBLISHABLE_KEY),
    checkDatabase(process.env.MERO_ORIGINAL_SUPABASE_URL, process.env.MERO_ORIGINAL_SUPABASE_PUBLISHABLE_KEY),
  ]);
  return Response.json({ grade, original }, { status: grade && original ? 200 : 503, headers });
}
