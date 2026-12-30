'use strict';

/*
 * Connects the FINQUEST Pages project to its KV namespace and admin key.
 * Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
 *
 *   node scripts/configure-pages.js
 */

const PROJECT = process.env.FINQUEST_PAGES_PROJECT || 'finquest';
const KV_NAMESPACE_ID = process.env.FINQUEST_KV_ID || 'b8a70c3ea8334d999f435bf32fa726b4';
const ADMIN_KEY = process.env.FINQUEST_ADMIN_KEY || 'finquest-5142';

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !token) {
  console.error('Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID first.');
  process.exit(1);
}

const binding = {
  env_vars: {
    FINQUEST_ADMIN_KEY: { type: 'secret_text', value: ADMIN_KEY },
  },
  kv_namespaces: {
    FINQUEST_KV: { namespace_id: KV_NAMESPACE_ID },
  },
};

(async () => {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ deployment_configs: { production: binding, preview: binding } }),
  });
  const data = await res.json();
  if (!data.success) {
    console.error('Failed:', JSON.stringify(data.errors));
    process.exit(1);
  }
  const cfg = data.result.deployment_configs;
  console.log('Project:', data.result.name, '->', data.result.subdomain);
  console.log('Production KV:', Object.keys(cfg.production.kv_namespaces || {}).join(', ') || '(none)');
  console.log('Production env:', Object.keys(cfg.production.env_vars || {}).join(', ') || '(none)');
  console.log('Preview KV:', Object.keys(cfg.preview.kv_namespaces || {}).join(', ') || '(none)');
})();
