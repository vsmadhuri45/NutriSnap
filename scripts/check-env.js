// Runs before the web build on Vercel. Fails the build with a clear message
// if the Supabase settings are missing, instead of shipping a site that
// silently runs in demo mode.
const missing = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'].filter(
  (k) => !process.env[k] || process.env[k].includes('YOUR-PROJECT'),
);
if (missing.length) {
  console.error(
    `\n✖ Missing environment variable(s): ${missing.join(', ')}\n` +
      `  Add them in Vercel > Project > Settings > Environment Variables,\n` +
      `  ticked for Production, Preview and Development, then redeploy.\n` +
      `  (VERCEL_ENV for this build: ${process.env.VERCEL_ENV ?? 'unknown'})\n`,
  );
  process.exit(1);
}
console.log('✓ Supabase environment variables are set for this build.');
