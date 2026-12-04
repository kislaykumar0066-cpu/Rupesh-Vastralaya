import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const [userId, action] = process.argv.slice(2);
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!process.env.SUPABASE_URL || !serviceKey) {
  console.error('Set SUPABASE_URL and the server-only SUPABASE_SECRET_KEY before running this command.');
  process.exit(1);
}
if (!userId || !['grant', 'revoke'].includes(action)) {
  console.error('Usage: npm run admin:role -- <verified-auth-user-uuid> <grant|revoke>');
  process.exit(1);
}

const projectUrl = process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const client = createClient(projectUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

if (action === 'grant') {
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error || !data.user) {
    console.error('No Supabase Auth user exists for that UUID.');
    process.exit(1);
  }
  if (!data.user.email_confirmed_at) {
    console.error('Verify the account email before granting admin access.');
    process.exit(1);
  }
  const { error: grantError } = await client.from('admin_users').upsert({
    user_id: data.user.id,
    granted_by: process.env.ADMIN_PROVISIONED_BY || 'operator',
  });
  if (grantError) {
    console.error(`Could not grant admin role: ${grantError.message}`);
    process.exit(1);
  }
  console.log(`Admin access granted to verified account ${data.user.email}.`);
} else {
  const { error } = await client.from('admin_users').delete().eq('user_id', userId);
  if (error) {
    console.error(`Could not revoke admin role: ${error.message}`);
    process.exit(1);
  }
  await client.from('auth_sessions').delete().eq('user_id', userId);
  console.log(`Admin access revoked for ${userId}; their server sessions were invalidated.`);
}
