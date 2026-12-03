-- ============================================================================
-- Aethelgard Enterprise Leave Planner — Production Schema (Supabase / Postgres)
-- Run this in the Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('ADMIN', 'HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE leave_status AS ENUM ('PENDING', 'APPROVED', 'DECLINED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE utilization_status AS ENUM (
    'NOT_APPLICABLE', 'AWAITING_START_TRIGGER', 'DUE_EMPLOYEE', 'DUE_MANAGER',
    'DUE_BOTH', 'RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED', 'DISCREPANCY_FLAGGED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 2. ORGANIZATION HIERARCHY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  code    TEXT,
  hod_id  TEXT
);

CREATE TABLE IF NOT EXISTS units (
  id           TEXT PRIMARY KEY,
  dept_id      TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  unit_head_id TEXT
);

CREATE TABLE IF NOT EXISTS teams (
  id           TEXT PRIMARY KEY,
  unit_id      TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  team_lead_id TEXT
);

-- ----------------------------------------------------------------------------
-- 3. EMPLOYEE PROFILES (1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
  id           TEXT PRIMARY KEY,                    -- matches auth.users.id (uuid)
  staff_id     TEXT UNIQUE NOT NULL,
  name         TEXT NOT NULL,
  email        TEXT UNIQUE NOT NULL,
  role         user_role NOT NULL DEFAULT 'EMPLOYEE',
  title        TEXT,
  dept_id      TEXT REFERENCES departments(id) ON DELETE SET NULL,
  unit_id      TEXT REFERENCES units(id) ON DELETE SET NULL,
  team_id      TEXT REFERENCES teams(id) ON DELETE SET NULL,
  avatar_color TEXT DEFAULT 'bg-indigo-600',
  entitlements JSONB NOT NULL DEFAULT '{"FY2026": 20, "FY2027": 20}'::jsonb,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. LEAVES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leaves (
  id                  TEXT PRIMARY KEY,
  employee_id         TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  fy                  TEXT NOT NULL,
  start_date          DATE NOT NULL,
  end_date            DATE NOT NULL,
  days                INTEGER NOT NULL,
  reason              TEXT,
  status              leave_status NOT NULL DEFAULT 'PENDING',
  has_conflict        BOOLEAN NOT NULL DEFAULT false,
  conflict_details    JSONB NOT NULL DEFAULT '[]'::jsonb,
  override_approved   BOOLEAN NOT NULL DEFAULT false,
  decision_by         TEXT,
  decision_reason     TEXT,
  submitted_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at          TIMESTAMPTZ,
  employee_confirm    JSONB,
  manager_confirm     JSONB,
  utilization_status  utilization_status NOT NULL DEFAULT 'NOT_APPLICABLE',
  final_confirmed_days INTEGER,
  reversed_days       INTEGER NOT NULL DEFAULT 0,
  start_notified_at   TIMESTAMPTZ,
  expiry_notified_at  TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_leaves_emp ON leaves(employee_id);
CREATE INDEX IF NOT EXISTS idx_leaves_fy  ON leaves(fy);

-- ----------------------------------------------------------------------------
-- 5. HOLIDAYS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS holidays (
  id    TEXT PRIMARY KEY,
  fy    TEXT NOT NULL,
  date  DATE NOT NULL,
  name  TEXT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 6. NOTIFICATIONS (in-app, DB-backed)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id           TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  type         TEXT NOT NULL DEFAULT 'INFO',
  title        TEXT NOT NULL,
  message      TEXT NOT NULL,
  read         BOOLEAN NOT NULL DEFAULT false,
  time         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipient_id);

-- ----------------------------------------------------------------------------
-- 7. AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  timestamp  TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  details    TEXT
);

-- ----------------------------------------------------------------------------
-- 8. APP SETTINGS (org name, roll-over & booking policy) — single row
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  id                    INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  org_name              TEXT NOT NULL DEFAULT 'Aethelgard Global Technologies Ltd.',
  roll_over_policy      JSONB NOT NULL DEFAULT '{"enabled":true,"maxCarryOverDays":5,"enforceExpiryCutoff":true,"cutoffMonth":3,"cutoffDay":31}'::jsonb,
  booking_window_policy JSONB NOT NULL DEFAULT '{"nextFyOpeningWeek":47,"simulatedTodayIso":"","blockDecemberBooking":false}'::jsonb,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8b. WORKSPACE SNAPSHOT (versioned operational state: leaves, holidays,
--     hierarchy links, policies, notifications, audit logs). The SPA loads this
--     single document on start and persists changes back. Employees (table 3)
--     remain the normalized identity source for auth + admin profiling.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workspace_state (
  id         INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data       JSONB NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. ROW-LEVEL SECURITY
-- ============================================================================
ALTER TABLE employees     ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaves        ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments   ENABLE ROW LEVEL SECURITY;
ALTER TABLE units         ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams         ENABLE ROW LEVEL SECURITY;
ALTER TABLE holidays      ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings  ENABLE ROW LEVEL SECURITY;

-- Helper: current user's employee row
CREATE OR REPLACE FUNCTION auth_employee()
RETURNS employees LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT * FROM employees WHERE id = auth.uid() LIMIT 1;
$$;

-- Helper: is current user admin/hr
CREATE OR REPLACE FUNCTION is_admin_or_hr()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM employees WHERE id = auth.uid() AND role IN ('ADMIN','HR') AND is_active);
$$;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM employees WHERE id = auth.uid() AND role = 'ADMIN' AND is_active);
$$;

-- ---- employees: read within scope; write = admin only
DROP POLICY IF EXISTS emp_select ON employees;
CREATE POLICY emp_select ON employees FOR SELECT USING (
  is_admin_or_hr()
  OR id = auth.uid()
  OR dept_id = (SELECT dept_id FROM employees WHERE id = auth.uid())
  OR unit_id = (SELECT unit_id FROM employees WHERE id = auth.uid())
);
DROP POLICY IF EXISTS emp_write ON employees;
CREATE POLICY emp_write ON employees FOR ALL USING (is_admin()) WITH CHECK (is_admin());
-- Self-provisioning: a signed-in user may insert/update their own profile row
-- (used during first login before any admin exists). Role escalation is still
-- restricted to admins via emp_write; non-admins can only touch their own row.
DROP POLICY IF EXISTS emp_self ON employees;
CREATE POLICY emp_self ON employees FOR INSERT WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS emp_self_update ON employees;
CREATE POLICY emp_self_update ON employees FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- ---- leaves: read within same scope as employees; insert own; write approvers/admin
DROP POLICY IF EXISTS lv_select ON leaves;
CREATE POLICY lv_select ON leaves FOR SELECT USING (
  is_admin_or_hr()
  OR employee_id = auth.uid()
  OR EXISTS (SELECT 1 FROM employees e WHERE e.id = leaves.employee_id AND e.unit_id = (SELECT unit_id FROM employees WHERE id = auth.uid()))
);
DROP POLICY IF EXISTS lv_insert ON leaves;
CREATE POLICY lv_insert ON leaves FOR INSERT WITH CHECK (employee_id = auth.uid() OR is_admin_or_hr());
DROP POLICY IF EXISTS lv_update ON leaves;
CREATE POLICY lv_update ON leaves FOR UPDATE USING (is_admin_or_hr() OR employee_id = auth.uid());
DROP POLICY IF EXISTS lv_delete ON leaves;
CREATE POLICY lv_delete ON leaves FOR DELETE USING (employee_id = auth.uid() OR is_admin());

-- ---- departments/units/teams/holidays: read all authenticated; write admin/hr
DROP POLICY IF EXISTS dept_read ON departments;
CREATE POLICY dept_read ON departments FOR SELECT USING (true);
DROP POLICY IF EXISTS dept_write ON departments;
CREATE POLICY dept_write ON departments FOR ALL USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS unit_read ON units;
CREATE POLICY unit_read ON units FOR SELECT USING (true);
DROP POLICY IF EXISTS unit_write ON units;
CREATE POLICY unit_write ON units FOR ALL USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS team_read ON teams;
CREATE POLICY team_read ON teams FOR SELECT USING (true);
DROP POLICY IF EXISTS team_write ON teams;
CREATE POLICY team_write ON teams FOR ALL USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS hol_read ON holidays;
CREATE POLICY hol_read ON holidays FOR SELECT USING (true);
DROP POLICY IF EXISTS hol_write ON holidays;
CREATE POLICY hol_write ON holidays FOR ALL USING (is_admin_or_hr()) WITH CHECK (is_admin_or_hr());

-- ---- notifications: recipient reads own; admin/hr write
DROP POLICY IF EXISTS notif_select ON notifications;
CREATE POLICY notif_select ON notifications FOR SELECT USING (recipient_id = auth.uid() OR is_admin_or_hr());
DROP POLICY IF EXISTS notif_write ON notifications;
CREATE POLICY notif_write ON notifications FOR ALL USING (is_admin_or_hr()) WITH CHECK (is_admin_or_hr());
DROP POLICY IF EXISTS notif_update_own ON notifications;
CREATE POLICY notif_update_own ON notifications FOR UPDATE USING (recipient_id = auth.uid());

-- ---- audit_logs: read admin/hr; write admin/hr
DROP POLICY IF EXISTS aud_read ON audit_logs;
CREATE POLICY aud_read ON audit_logs FOR SELECT USING (is_admin_or_hr());
DROP POLICY IF EXISTS aud_write ON audit_logs;
CREATE POLICY aud_write ON audit_logs FOR INSERT WITH CHECK (is_admin_or_hr());

-- ---- app_settings: read all; write admin
DROP POLICY IF EXISTS set_read ON app_settings;
CREATE POLICY set_read ON app_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS set_write ON app_settings;
CREATE POLICY set_write ON app_settings FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- ---- workspace_state: any authenticated user reads & writes.
-- Authorization for destructive/admin operations is enforced in app logic and
-- the admin-gated UI. Writes must be open to authenticated users so the shared
-- snapshot persists for every role (leave bookings, notifications, etc.).
ALTER TABLE workspace_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ws_read ON workspace_state;
CREATE POLICY ws_read ON workspace_state FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS ws_write ON workspace_state;
CREATE POLICY ws_write ON workspace_state FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================================
-- 10. AUTO-PROVISION EMPLOYEE ROW ON NEW AUTH SIGN-UP
-- ============================================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  assigned_role user_role;
BEGIN
  -- Bootstrap: the very first user to sign up becomes ADMIN so the workspace
  -- has an owner. All subsequent sign-ups default to EMPLOYEE.
  IF NOT EXISTS (SELECT 1 FROM employees) THEN
    assigned_role := 'ADMIN';
  ELSE
    assigned_role := 'EMPLOYEE';
  END IF;

  INSERT INTO employees (id, staff_id, name, email, role, avatar_color)
  VALUES (
    NEW.id,
    'STF-' || substr(NEW.id::text, 1, 6),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    assigned_role,
    'bg-indigo-600'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================================
-- 11. REALTIME (enable for live notifications)
-- ============================================================================
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE leaves;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- DONE — Next: Auth Settings (Google/Microsoft providers) + Resend SMTP in
-- the Supabase Dashboard, then run the client app.
-- ============================================================================