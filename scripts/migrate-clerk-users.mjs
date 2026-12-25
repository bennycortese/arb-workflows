// Copies users from the Clerk development instance to production and moves their saved
// data to the new user IDs. Safe to run again: users already copied are reused.
//
//   node --env-file=.env scripts/migrate-clerk-users.mjs              dry run, changes nothing
//   node --env-file=.env scripts/migrate-clerk-users.mjs --apply      copy users and move data
//   node --env-file=.env scripts/migrate-clerk-users.mjs --rollback   point data back at the old IDs
const TABLES = ['workflows', 'subscriptions', 'telegram_connections', 'telegram_connect_tokens'];
const APPLY = process.argv.includes('--apply');
const ROLLBACK = process.argv.includes('--rollback');

const env = name => process.env[name] ?? (() => { throw new Error(`${name} is not set`); })();
const DEV = env('CLERK_SECRET_KEY');
const PROD = env('CLERK_SECRET_KEY_PROD');
const SUPABASE = env('NEXT_PUBLIC_SUPABASE_URL');
const SERVICE = env('SUPABASE_SERVICE_ROLE_KEY');
if (APPLY && ROLLBACK) throw new Error('Use --apply or --rollback, not both');
if (!DEV.startsWith('sk_test_') || !PROD.startsWith('sk_live_')) {
  throw new Error('CLERK_SECRET_KEY must be the development key and CLERK_SECRET_KEY_PROD the live key');
}

async function request(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${new URL(url).pathname} failed (${res.status}): ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const clerk = (key, path, body) => request(`https://api.clerk.com/v1${path}`, {
  method: body ? 'POST' : 'GET',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body),
});
const table = (name, query, init = {}) => request(`${SUPABASE}/rest/v1/${name}?${query}`, {
  ...init,
  headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
});

async function allUsers(key) {
  const users = [];
  for (;;) {
    const page = await clerk(key, `/users?limit=100&offset=${users.length}&order_by=created_at`);
    users.push(...page);
    if (page.length < 100) return users;
  }
}
const primaryEmail = u => u.email_addresses.find(e => e.id === u.primary_email_address_id) ?? u.email_addresses[0];

const [devUsers, prodUsers] = await Promise.all([allUsers(DEV), allUsers(PROD)]);
const findCopy = (u, email) => prodUsers.find(p => p.external_id === u.id
  || p.email_addresses.some(e => e.email_address.toLowerCase() === email.toLowerCase()));

let moved = 0;
for (const user of devUsers) {
  const email = primaryEmail(user);
  // An unverified address could belong to someone else, and creating the user would verify it
  if (email?.verification?.status !== 'verified') { console.log(`${user.id}: skipped, no verified email`); continue; }

  let copy = findCopy(user, email.email_address);
  if (!copy && APPLY) {
    copy = await clerk(PROD, '/users', {
      external_id: user.id,
      email_address: [email.email_address],
      first_name: user.first_name ?? undefined,
      last_name: user.last_name ?? undefined,
      public_metadata: user.public_metadata,
      skip_password_requirement: true,
      created_at: new Date(user.created_at).toISOString(),
    });
  }
  const [from, to] = ROLLBACK ? [copy?.id, user.id] : [user.id, copy?.id];
  const counts = [];
  for (const name of TABLES) {
    if (!from) continue;
    const filter = `user_id=eq.${encodeURIComponent(from)}`;
    const rows = (APPLY || ROLLBACK) && to
      ? await table(name, filter, { method: 'PATCH', body: JSON.stringify({ user_id: to }) })
      : await table(name, `${filter}&select=user_id`);
    if (rows.length) counts.push(`${name} ${rows.length}`);
    moved += rows.length;
  }
  console.log(`${user.id} -> ${copy?.id ?? '(new user)'}: ${counts.join(', ') || 'no saved data'}${user.password_enabled ? ' [has a password: must reset it]' : ''}`);
}
console.log(`${devUsers.length} users, ${moved} rows ${APPLY || ROLLBACK ? 'moved' : 'to move (dry run, nothing changed)'}`);
