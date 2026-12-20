import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { getPublicSupabaseConfig } from '../lib/supabase-config.ts';

nextEnv.loadEnvConfig(process.cwd());
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const rawKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
console.log(JSON.stringify({ configuration: {
  urlPresent: !!rawUrl,
  urlHasWhitespace: /\s/.test(rawUrl),
  duplicatedAssignment: /^NEXT_PUBLIC_SUPABASE_URL\s*=/.test(rawUrl.trim()),
  keyPresent: !!rawKey,
  publishableKeyFormat: /^sb_publishable_[A-Za-z0-9_-]+$/.test(rawKey.trim()),
} }));
const { url, key } = getPublicSupabaseConfig();
console.log('Normalized public configuration is valid. No credential values are printed.');
const redact = value => String(value ?? '').split(key).join('[redacted]').split(url).join('[project URL]');
if (/^NEXT_PUBLIC_SUPABASE_URL\s*=/.test(rawUrl.trim())) {
  try {
    createClient(rawUrl, rawKey);
  } catch (error) {
    console.log(JSON.stringify({originalClientError: {
      code: error.code ?? null,
      message: redact(error.message).split(rawUrl).join('[invalid project URL]'),
    }}));
  }
}
try {
  const response = await fetch(new URL('/rest/v1/', url), {
    headers: { apikey: key, Accept: 'application/openapi+json' },
    signal: AbortSignal.timeout(15000),
  });
  const schema = await response.json();
  const table = schema.definitions?.applications;
  console.log(JSON.stringify({ schemaHTTPStatus: response.status, applications: table ? {
    required: table.required,
    columns: Object.fromEntries(Object.entries(table.properties ?? {}).map(([name, column]) => [name, {type:column.type,format:column.format,default:column.default}])),
  } : 'Schema not visible to anonymous role' }));
} catch (error) {
  console.log(JSON.stringify({ schemaRequestError: redact(error.message) }));
}
if (process.argv.includes('--submit')) {
  const client = createClient(url, key, {auth: {
    storageKey: 'nexlevr-public-submissions', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
  }});
  const payload = {
    full_name: 'Fictional Demo Applicant', email: 'nexlevr-test@example.com', domain: 'Web Development',
    education: 'Fictional Example University', skills: 'React, TypeScript', portfolio_url: 'https://example.com/portfolio',
    motivation: 'Fictional submission to verify the internship demonstration.',
  };
  const {error,status,statusText} = await client.schema('public').from('applications').insert(payload).abortSignal(AbortSignal.timeout(15000));
  console.log(JSON.stringify({insert: {status,statusText,code:error?.code ?? null,message:redact(error?.message),details:redact(error?.details),hint:redact(error?.hint),success:!error}}));
  if (error) process.exitCode = 1;
}
