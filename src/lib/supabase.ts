import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://hqqblcavrmaasiifzqbq.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhxcWJsY2F2cm1hYXNpaWZ6cWJxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIyNzIxMzIsImV4cCI6MjA3Nzg0ODEzMn0.MkYIoze-pj3xPm2PVH0T_UOKjnjvMqruzgVXdRJIcDo';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});
