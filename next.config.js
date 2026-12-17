const { execSync } = require('child_process');

function resolveGitSha() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  }
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

const commitSha = resolveGitSha();
const builtAt = new Date().toISOString();
const compactStamp = builtAt.slice(2, 16).replace(/[-:T]/g, '');
const appBuildId = `${commitSha}-${compactStamp}`;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_APP_BUILD_ID: appBuildId,
    NEXT_PUBLIC_APP_COMMIT_SHA: commitSha,
    NEXT_PUBLIC_APP_BUILT_AT: builtAt,
  },
};

module.exports = nextConfig;
