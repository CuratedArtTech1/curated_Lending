const SUPABASE_URL = 'https://hqqblcavrmaasiifzqbq.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

async function createAdmins() {
  const users = [
    { email: 'meghan@ccg-art.com', password: 'ccg123', name: 'Meghan' },
    { email: 'valentina@ccg-art.com', password: 'ccg123', name: 'Valentina' }
  ];

  for (const user of users) {
    try {
      const authRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
          'apikey': SERVICE_ROLE_KEY
        },
        body: JSON.stringify({
          email: user.email,
          password: user.password,
          email_confirm: true,
          user_metadata: { name: user.name }
        })
      });

      const authData = await authRes.json();

      if (!authRes.ok) {
        if (authData.msg && authData.msg.includes('already registered')) {
          console.log(`✓ ${user.email} already exists`);

          const listRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(user.email)}`, {
            headers: {
              'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
              'apikey': SERVICE_ROLE_KEY
            }
          });
          const listData = await listRes.json();
          const userId = listData.users && listData.users[0] && listData.users[0].id;

          if (userId) {
            const updateRes = await fetch(`${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${userId}`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
                'apikey': SERVICE_ROLE_KEY,
                'Prefer': 'return=minimal'
              },
              body: JSON.stringify({ role: 'admin', active: true })
            });

            if (updateRes.ok) {
              console.log(`✓ Updated ${user.email} to admin`);
            }
          }
        } else {
          console.error(`Error for ${user.email}:`, authData);
        }
        continue;
      }

      const userId = authData.id;
      console.log(`✓ Created user: ${user.email}`);

      const profileRes = await fetch(`${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
          'apikey': SERVICE_ROLE_KEY,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({ role: 'admin', active: true })
      });

      if (profileRes.ok) {
        console.log(`✓ Set ${user.email} as admin`);
      }
    } catch (error) {
      console.error(`Error processing ${user.email}:`, error.message);
    }
  }
}

createAdmins();
