import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  // eslint-disable-next-line no-console
  console.warn(
    'Supabase env vars missing. Copy .env.example to .env and fill VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.'
  );
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type AppRole = 'ADMIN' | 'HR' | 'HOD' | 'UNIT_HEAD' | 'TEAM_LEAD' | 'EMPLOYEE';

export interface EmployeeRow {
  id: string;
  staff_id: string;
  name: string;
  email: string;
  role: AppRole;
  title: string | null;
  dept_id: string | null;
  unit_id: string | null;
  team_id: string | null;
  avatar_color: string | null;
  entitlements: Record<string, number>;
  is_active: boolean;
}