import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const version =
    process.env.NEXT_PUBLIC_APP_BUILD_ID ||
    (process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : 'dev');

  const commitSha =
    (process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : '') ||
    process.env.NEXT_PUBLIC_APP_COMMIT_SHA ||
    'dev';

  const builtAt = process.env.NEXT_PUBLIC_APP_BUILT_AT || new Date().toISOString();
  const commitMessage = process.env.VERCEL_GIT_COMMIT_MESSAGE || '';

  return NextResponse.json(
    {
      version,
      commitSha,
      builtAt,
      commitMessage,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  );
}
