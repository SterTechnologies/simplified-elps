import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import { notifyLeaveSubmitted, notifyLeaveDecided } from './lib/notify';
import {
  Building2,
  Calendar as CalendarIcon,
  Users,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Edit3,
  Check,
  X,
  Plus,
  Bell,
  FileText,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Layers,
  UserCheck,
  Briefcase,
  Sliders,
  ArrowRight,
  History,
  Terminal,
  Database,
  Code2,
  RotateCcw,
  Crown,
  UserCog,
  Award,
  Copy,
  Sparkles,
  Server,
  CalendarDays,
  BarChart3,
  RefreshCw,
  Hourglass,
  Upload,
  Download,
  FileSpreadsheet
} from 'lucide-react';

// ============================================================================
// 1. INITIAL SEED DATABASE & HIERARCHY (JAN–DEC FY2026 / FY2027 + ROLL-OVER)
// ============================================================================

const STORAGE_KEY = 'aethelgard_leave_planner_db_v3';

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const INITIAL_SEED_DB = {
  schemaVersion: 5,
  orgName: 'Aethelgard Global Technologies Ltd.',
  rollOverPolicy: {
    enabled: true,
    maxCarryOverDays: 5,
    enforceExpiryCutoff: true,
    cutoffMonth: 3, // March (1-12)
    cutoffDay: 31,  // 31st -> e.g., March 31 of the new FY
  },
  bookingWindowPolicy: {
    nextFyOpeningWeek: 47, // ISO week of current FY when next-FY booking opens (default: Week 47)
    simulatedTodayIso: '', // Empty = use real system date; Dev Admin can override for UAT testing
    blockDecemberBooking: false, // Dev Admin toggle: true = prevent December leave bookings, false = allow/relax
  },
  holidays: [
    { id: 'hol-1', fy: 'FY2026', date: '2026-01-01', name: 'New Year Day' },
    { id: 'hol-2', fy: 'FY2026', date: '2026-05-01', name: 'Workers Day' },
    { id: 'hol-3', fy: 'FY2026', date: '2026-06-12', name: 'Democracy Day' },
    { id: 'hol-4', fy: 'FY2026', date: '2026-10-01', name: 'Independence Day' },
    { id: 'hol-5', fy: 'FY2026', date: '2026-12-25', name: 'Christmas Day' },
    { id: 'hol-6', fy: 'FY2026', date: '2026-12-28', name: 'Boxing Day (Observed)' },
    { id: 'hol-7', fy: 'FY2027', date: '2027-01-01', name: 'New Year Day' },
    { id: 'hol-8', fy: 'FY2027', date: '2027-05-03', name: 'Workers Day (Observed)' },
    { id: 'hol-9', fy: 'FY2027', date: '2027-10-01', name: 'Independence Day' },
  ],
  departments: [
    { id: 'dept-eng', name: 'Engineering & Product', code: 'ENG', hodId: 'emp-2' },
    { id: 'dept-fin', name: 'Finance & Treasury', code: 'FIN', hodId: 'emp-9' },
    { id: 'dept-ops', name: 'People & Systems Ops', code: 'OPS', hodId: 'emp-11' },
  ],
  units: [
    { id: 'unit-platform', deptId: 'dept-eng', name: 'Core Platform Unit', unitHeadId: 'emp-3' },
    { id: 'unit-app', deptId: 'dept-eng', name: 'Client Applications Unit', unitHeadId: 'emp-7' },
    { id: 'unit-corpfin', deptId: 'dept-fin', name: 'Corporate Accounting Unit', unitHeadId: 'emp-9' },
    { id: 'unit-hr', deptId: 'dept-ops', name: 'Human Capital Unit', unitHeadId: 'emp-11' },
    { id: 'unit-sys', deptId: 'dept-ops', name: 'Enterprise Platform Admin Unit', unitHeadId: 'emp-1' },
  ],
  teams: [
    { id: 'team-cloud', unitId: 'unit-platform', name: 'Cloud Infrastructure Team', teamLeadId: 'emp-12' },
    { id: 'team-sec', unitId: 'unit-platform', name: 'Security & Reliability Team', teamLeadId: 'emp-6' },
    { id: 'team-web', unitId: 'unit-app', name: 'Web Frontend Team', teamLeadId: 'emp-7' },
    { id: 'team-audit', unitId: 'unit-corpfin', name: 'Tax & Statutory Audit Team', teamLeadId: 'emp-9' },
    { id: 'team-people', unitId: 'unit-hr', name: 'HR Business Partners Team', teamLeadId: 'emp-11' },
    { id: 'team-devadmin', unitId: 'unit-sys', name: 'DevOps & Identity Admin Team', teamLeadId: 'emp-1' },
  ],
  // Distinct Roles:
  // 'ADMIN'     -> System / Dev Admin (Technical & Structural Provisioning ONLY)
  // 'HR'        -> Human Resources Operations (Policy, Holidays, Utilization & Compliance)
  // 'HOD'       -> Head of Department (Sees all Units & Teams in assigned Dept)
  // 'UNIT_HEAD' -> Unit Head (Sees & approves across assigned Unit)
  // 'TEAM_LEAD' -> Team Lead (Sees Unit, approves & overrides for assigned Team)
  // 'EMPLOYEE'  -> Employee (Books leave, sees own Unit only)
  employees: [
    {
      id: 'emp-1',
      staffId: 'STF-001',
      name: 'Seyi Adewale',
      email: 'seyi.adewale@aethelgard.io',
      role: 'ADMIN',
      title: 'Principal Systems & Dev Admin',
      deptId: 'dept-ops',
      unitId: 'unit-sys',
      teamId: 'team-devadmin',
      avatarColor: 'bg-slate-800',
      entitlements: { FY2026: 25, FY2027: 25 },
    },
    {
      id: 'emp-11',
      staffId: 'STF-002',
      name: 'Amara Okafor',
      email: 'amara.okafor@aethelgard.io',
      role: 'HR',
      title: 'HR Operations Lead',
      deptId: 'dept-ops',
      unitId: 'unit-hr',
      teamId: 'team-people',
      avatarColor: 'bg-indigo-600',
      entitlements: { FY2026: 26, FY2027: 26 },
    },
    {
      id: 'emp-2',
      staffId: 'STF-003',
      name: 'Dr. Tunde Bakare',
      email: 'tunde.bakare@aethelgard.io',
      role: 'HOD',
      title: 'Head of Engineering & Product',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-cloud',
      avatarColor: 'bg-emerald-600',
      entitlements: { FY2026: 25, FY2027: 25 },
    },
    {
      id: 'emp-3',
      staffId: 'STF-004',
      name: 'Chidinma Eze',
      email: 'chidinma.eze@aethelgard.io',
      role: 'UNIT_HEAD',
      title: 'Unit Head, Core Platform',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-cloud',
      avatarColor: 'bg-sky-600',
      entitlements: { FY2026: 24, FY2027: 24 },
    },
    {
      id: 'emp-12',
      staffId: 'STF-005',
      name: 'Ibrahim Danjuma',
      email: 'ibrahim.danjuma@aethelgard.io',
      role: 'TEAM_LEAD',
      title: 'Team Lead, Cloud Infrastructure',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-cloud',
      avatarColor: 'bg-cyan-600',
      entitlements: { FY2026: 22, FY2027: 22 },
    },
    {
      id: 'emp-4',
      staffId: 'STF-006',
      name: 'David Mensah',
      email: 'david.mensah@aethelgard.io',
      role: 'EMPLOYEE',
      title: 'Senior Cloud Engineer',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-cloud',
      avatarColor: 'bg-blue-600',
      entitlements: { FY2026: 20, FY2027: 22 },
    },
    {
      id: 'emp-5',
      staffId: 'STF-007',
      name: 'Zainab Musa',
      email: 'zainab.musa@aethelgard.io',
      role: 'EMPLOYEE',
      title: 'DevOps Specialist',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-cloud',
      avatarColor: 'bg-purple-600',
      entitlements: { FY2026: 20, FY2027: 20 },
    },
    {
      id: 'emp-6',
      staffId: 'STF-008',
      name: 'Kemi Adeyemi',
      email: 'kemi.adeyemi@aethelgard.io',
      role: 'TEAM_LEAD',
      title: 'Team Lead, Security & Reliability',
      deptId: 'dept-eng',
      unitId: 'unit-platform',
      teamId: 'team-sec',
      avatarColor: 'bg-teal-600',
      entitlements: { FY2026: 22, FY2027: 22 },
    },
    {
      id: 'emp-7',
      staffId: 'STF-009',
      name: 'Samuel Nwachukwu',
      email: 'samuel.n@aethelgard.io',
      role: 'UNIT_HEAD',
      title: 'Unit Head, Client Applications',
      deptId: 'dept-eng',
      unitId: 'unit-app',
      teamId: 'team-web',
      avatarColor: 'bg-amber-600',
      entitlements: { FY2026: 24, FY2027: 24 },
    },
    {
      id: 'emp-8',
      staffId: 'STF-010',
      name: 'Fatima Bello',
      email: 'fatima.bello@aethelgard.io',
      role: 'EMPLOYEE',
      title: 'Staff Frontend Engineer',
      deptId: 'dept-eng',
      unitId: 'unit-app',
      teamId: 'team-web',
      avatarColor: 'bg-rose-600',
      entitlements: { FY2026: 20, FY2027: 20 },
    },
    {
      id: 'emp-9',
      staffId: 'STF-011',
      name: 'Emeka Obi',
      email: 'emeka.obi@aethelgard.io',
      role: 'HOD',
      title: 'Head of Finance & Treasury',
      deptId: 'dept-fin',
      unitId: 'unit-corpfin',
      teamId: 'team-audit',
      avatarColor: 'bg-slate-700',
      entitlements: { FY2026: 25, FY2027: 25 },
    },
    {
      id: 'emp-10',
      staffId: 'STF-012',
      name: 'Ngozi Uche',
      email: 'ngozi.uche@aethelgard.io',
      role: 'EMPLOYEE',
      title: 'Senior Tax Analyst',
      deptId: 'dept-fin',
      unitId: 'unit-corpfin',
      teamId: 'team-audit',
      avatarColor: 'bg-cyan-700',
      entitlements: { FY2026: 20, FY2027: 20 },
    },
  ],
  leaves: [
    {
      id: 'lv-101',
      employeeId: 'emp-4',
      fy: 'FY2026',
      startDate: '2026-12-14',
      endDate: '2026-12-18',
      days: 5,
      reason: 'End-of-year family vacation',
      status: 'APPROVED',
      hasConflict: false,
      conflictDetails: [],
      overrideApproved: false,
      decisionBy: 'Chidinma Eze',
      decisionReason: '',
      submittedAt: '2026-10-12 09:15',
      decidedAt: '2026-10-13 11:02',
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'AWAITING_START_TRIGGER',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
    {
      id: 'lv-102',
      employeeId: 'emp-5',
      fy: 'FY2026',
      startDate: '2026-12-16',
      endDate: '2026-12-22',
      days: 5,
      reason: 'Annual holiday travel & rest',
      status: 'PENDING',
      hasConflict: true,
      conflictDetails: ['David Mensah (Cloud Infrastructure Team: 2026-12-14 to 2026-12-18 [APPROVED])'],
      overrideApproved: false,
      decisionBy: null,
      decisionReason: '',
      submittedAt: '2026-11-20 14:30',
      decidedAt: null,
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'NOT_APPLICABLE',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
    {
      id: 'lv-103',
      employeeId: 'emp-6',
      fy: 'FY2027',
      startDate: '2027-01-11',
      endDate: '2027-01-15',
      days: 5,
      reason: 'Q1 rest using carried-over days',
      status: 'APPROVED',
      hasConflict: false,
      conflictDetails: [],
      overrideApproved: false,
      decisionBy: 'Chidinma Eze',
      decisionReason: '',
      submittedAt: '2026-11-02 10:05',
      decidedAt: '2026-11-03 16:20',
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'AWAITING_START_TRIGGER',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
    {
      id: 'lv-104',
      employeeId: 'emp-8',
      fy: 'FY2026',
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      days: 5,
      reason: 'Winter wellness break',
      status: 'APPROVED',
      hasConflict: false,
      conflictDetails: [],
      overrideApproved: false,
      decisionBy: 'Samuel Nwachukwu',
      decisionReason: '',
      submittedAt: '2026-10-25 08:40',
      decidedAt: '2026-10-26 09:10',
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'AWAITING_START_TRIGGER',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
    {
      id: 'lv-105',
      employeeId: 'emp-10',
      fy: 'FY2026',
      startDate: '2026-12-21',
      endDate: '2026-12-24',
      days: 4,
      reason: 'Festive season break',
      status: 'APPROVED',
      hasConflict: false,
      conflictDetails: [],
      overrideApproved: false,
      decisionBy: 'Emeka Obi',
      decisionReason: '',
      submittedAt: '2026-11-05 12:15',
      decidedAt: '2026-11-06 10:00',
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'AWAITING_START_TRIGGER',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
    {
      id: 'lv-106',
      employeeId: 'emp-4',
      fy: 'FY2026',
      startDate: '2026-11-16',
      endDate: '2026-11-20',
      days: 5,
      reason: 'Mid-November sprint recovery leave',
      status: 'APPROVED',
      hasConflict: false,
      conflictDetails: [],
      overrideApproved: false,
      decisionBy: 'Chidinma Eze',
      decisionReason: '',
      submittedAt: '2026-10-01 09:00',
      decidedAt: '2026-10-02 14:15',
      employeeConfirm: null,
      managerConfirm: null,
      utilizationStatus: 'DUE_BOTH',
      finalConfirmedDays: null,
      reversedDays: 0,
    },
  ],
  notifications: [
    {
      id: 'notif-1',
      recipientId: 'emp-3',
      type: 'WARNING',
      title: 'Unit Overlap Flagged',
      message: 'Zainab Musa requested Dec 16–22, overlapping with David Mensah in Cloud Infrastructure Team.',
      time: '2026-11-20 14:30',
      read: false,
    },
    {
      id: 'notif-2',
      recipientId: 'emp-12',
      type: 'WARNING',
      title: 'Team Overlap Flagged',
      message: 'Zainab Musa (Cloud Infrastructure Team) requested Dec 16–22, overlapping with David Mensah.',
      time: '2026-11-20 14:30',
      read: false,
    },
    {
      id: 'notif-3',
      recipientId: 'emp-5',
      type: 'WARNING',
      title: 'Overlap Alert at Submission',
      message: 'Your leave (Dec 16–22) overlaps with David Mensah in your Team/Unit. Flagged for Team Lead & Unit Head review.',
      time: '2026-11-20 14:30',
      read: false,
    },
  ],
  auditLogs: [
    {
      id: 'aud-1',
      timestamp: '2026-10-13 11:02',
      actor: 'Chidinma Eze (UNIT_HEAD)',
      action: 'LEAVE_APPROVED',
      target: 'David Mensah (lv-101)',
      details: 'Approved 5 business days annual leave (2026-12-14 to 2026-12-18).',
    },
    {
      id: 'aud-2',
      timestamp: '2026-11-20 14:30',
      actor: 'Zainab Musa (EMPLOYEE)',
      action: 'OVERLAP_FLAGGED_SUBMISSION',
      target: 'Zainab Musa (lv-102)',
      details: 'Submitted 5 business days leave (2026-12-16 to 2026-12-22). Flagged overlap with David Mensah in Cloud Infrastructure Team.',
    },
  ],
};

const FINANCIAL_YEARS = {
  FY2026: {
    label: 'FY2026',
    year: 2026,
    priorFy: null,
    start: '2026-01-01',
    end: '2026-12-31',
    months: Array.from({ length: 12 }, (_, m) => ({ year: 2026, month: m })),
  },
  FY2027: {
    label: 'FY2027',
    year: 2027,
    priorFy: 'FY2026',
    start: '2027-01-01',
    end: '2027-12-31',
    months: Array.from({ length: 12 }, (_, m) => ({ year: 2027, month: m })),
  },
};

const ROLE_DEFINITIONS = {
  ADMIN: {
    code: 'ADMIN',
    label: 'System / Dev Admin',
    badgeClass: 'bg-slate-800 text-white border-slate-600',
    pillClass: 'bg-slate-900 text-indigo-300 border-indigo-500/40',
    permissions: [
      'Edit Organization Name',
      'Create Employee Profiles & Assign Dept → Unit → Team',
      'Set Annual Leave Entitlements & Roll-Over Carry-Over Policy',
      'Configure Roll-Over Expiry Cutoff & Next-FY Opening Week (Default: Wk 47)',
      'Designate Dept Heads, Unit Heads & Team Leads',
    ],
  },
  HR: {
    code: 'HR',
    label: 'HR Operations',
    badgeClass: 'bg-indigo-600 text-white border-indigo-400',
    pillClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
    permissions: [
      'Organization-Wide Leave & Utilization Oversight',
      'Manage Financial Year Public Holidays',
      'Monitor Entitlement Burn-Rate & Compliance Reports',
      'View All Departments & Units Calendar',
    ],
  },
  HOD: {
    code: 'HOD',
    label: 'Head of Department',
    badgeClass: 'bg-emerald-600 text-white border-emerald-400',
    pillClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    permissions: [
      'View All Units & Teams Under Assigned Department',
      'Strict Isolation From Other Departments',
      'Approve / Override / Decline Escalated Dept Leaves',
    ],
  },
  UNIT_HEAD: {
    code: 'UNIT_HEAD',
    label: 'Unit Head',
    badgeClass: 'bg-sky-600 text-white border-sky-400',
    pillClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    permissions: [
      'View Leave Plans Within Assigned Unit Only',
      'Approve / Override Conflicts / Decline Unit Leaves',
      'External Units Strictly Hidden',
    ],
  },
  TEAM_LEAD: {
    code: 'TEAM_LEAD',
    label: 'Team Lead',
    badgeClass: 'bg-cyan-600 text-white border-cyan-400',
    pillClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    permissions: [
      'View Leave Plans Within Assigned Unit',
      'Approve / Override Conflicts / Decline Team Leaves',
      'External Units Strictly Hidden',
    ],
  },
  EMPLOYEE: {
    code: 'EMPLOYEE',
    label: 'Employee',
    badgeClass: 'bg-blue-600 text-white border-blue-400',
    pillClass: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    permissions: [
      'Book Annual Leave for Current/Next FY',
      'Receive Instant Team/Unit Overlap Alerts',
      'View Own Unit Calendar Only (External Units Hidden)',
    ],
  },
};

// ============================================================================
// HELPER UTILITIES: TIMEZONE-SAFE DATES, BUSINESS DAYS & ROLL-OVER ENGINE
// ============================================================================

function parseLocalDate(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const parts = isoStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d);
}

function formatLocalDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCutoffIsoForFY(fyKey, policy) {
  const fyMeta = FINANCIAL_YEARS[fyKey];
  if (!fyMeta || !policy) return null;
  const month = Math.max(1, Math.min(12, Number(policy.cutoffMonth) || 3));
  const maxDayInMonth = new Date(fyMeta.year, month, 0).getDate();
  const day = Math.max(1, Math.min(maxDayInMonth, Number(policy.cutoffDay) || 31));
  return `${fyMeta.year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatCutoffLabel(fyKey, policy) {
  const iso = getCutoffIsoForFY(fyKey, policy);
  if (!iso) return '';
  const dt = parseLocalDate(iso);
  return `${MONTH_NAMES_SHORT[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

/**
 * Computes ISO-8601 week number (1..53) and ISO week-year for a local Date object.
 */
function getIsoWeekInfo(dateObj) {
  const target = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const dayNum = (target.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
  target.setDate(target.getDate() - dayNum + 3); // Nearest Thursday
  const isoYear = target.getFullYear();
  const firstThursday = new Date(isoYear, 0, 4);
  const firstDayNum = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNum + 3);
  const week = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
  return { isoYear, week };
}

/**
 * Returns the Monday local Date of a given ISO week (1..53) in `year`.
 */
function getMondayOfIsoWeek(year, weekNumber) {
  const jan4 = new Date(year, 0, 4);
  const jan4Day = (jan4.getDay() + 6) % 7; // Monday = 0
  const week1Monday = new Date(year, 0, 4 - jan4Day);
  const targetMonday = new Date(week1Monday);
  targetMonday.setDate(week1Monday.getDate() + (weekNumber - 1) * 7);
  return targetMonday;
}

/**
 * Evaluates whether booking is open for `targetFyKey` given the current reference date
 * and the Admin-configured `nextFyOpeningWeek` (default: ISO Week 47).
 */
function evaluateNextFyBookingWindow(targetFyKey, bookingWindowPolicy) {
  const policy = bookingWindowPolicy || INITIAL_SEED_DB.bookingWindowPolicy;
  const openingWeek = Math.max(1, Math.min(53, Number(policy.nextFyOpeningWeek) || 47));
  const refDate = policy.simulatedTodayIso
    ? parseLocalDate(policy.simulatedTodayIso) || new Date()
    : new Date();

  const currentCalYear = refDate.getFullYear();
  const { week: currentIsoWeek } = getIsoWeekInfo(refDate);
  const targetMeta = FINANCIAL_YEARS[targetFyKey];

  if (!targetMeta) {
    return { isOpen: false, isFutureFy: false, openingWeek, currentIsoWeek, refDateIso: formatLocalDate(refDate) };
  }

  // Current or past FY is always open for its own year
  if (targetMeta.year <= currentCalYear) {
    return {
      isOpen: true,
      isFutureFy: false,
      openingWeek,
      currentIsoWeek,
      refDateIso: formatLocalDate(refDate),
      openingDateLabel: null,
    };
  }

  // Immediate next FY (e.g., FY2027 during 2026) opens starting from ISO Week `openingWeek`
  const openingMonday = getMondayOfIsoWeek(currentCalYear, openingWeek);
  const openingIso = formatLocalDate(openingMonday);
  const openingDateLabel = `${MONTH_NAMES_SHORT[openingMonday.getMonth()]} ${openingMonday.getDate()}, ${openingMonday.getFullYear()}`;
  const isImmediateNextFy = targetMeta.year === currentCalYear + 1;
  const isOpen = isImmediateNextFy && currentIsoWeek >= openingWeek;

  return {
    isOpen,
    isFutureFy: true,
    openingWeek,
    currentIsoWeek,
    refDateIso: formatLocalDate(refDate),
    openingIso,
    openingDateLabel,
  };
}

/**
 * Synchronizes employee roles whenever Dept Head, Unit Head, or Team Lead seats change.
 * Promotes newly appointed leaders (without downgrading ADMIN/HR) and demotes outgoing
 * leaders back to EMPLOYEE if they hold no remaining leadership posts.
 */
function syncLeadershipRoles(employees, departments, units, teams) {
  const hodIds = new Set(departments.map((d) => d.hodId).filter(Boolean));
  const unitHeadIds = new Set(units.map((u) => u.unitHeadId).filter(Boolean));
  const teamLeadIds = new Set(teams.map((t) => t.teamLeadId).filter(Boolean));

  return employees.map((emp) => {
    if (emp.role === 'ADMIN' || emp.role === 'HR') return emp;
    if (hodIds.has(emp.id)) return { ...emp, role: 'HOD' };
    if (unitHeadIds.has(emp.id)) return { ...emp, role: 'UNIT_HEAD' };
    if (teamLeadIds.has(emp.id)) return { ...emp, role: 'TEAM_LEAD' };
    return { ...emp, role: 'EMPLOYEE' };
  });
}

function countBusinessDays(startStr, endStr, holidayDatesSet) {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  if (!start || !end || end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    const iso = formatLocalDate(cur);
    if (day !== 0 && day !== 6 && !holidayDatesSet.has(iso)) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function countBusinessDaysUpToCutoff(startStr, endStr, cutoffIso, holidayDatesSet) {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  const cutoff = parseLocalDate(cutoffIso);
  if (!start || !end || !cutoff || end < start || start > cutoff) return 0;
  const effectiveEnd = end <= cutoff ? end : cutoff;
  return countBusinessDays(formatLocalDate(start), formatLocalDate(effectiveEnd), holidayDatesSet);
}

/**
 * Computes comprehensive FY entitlement including Admin-configured Roll-Over & Expiry Cutoff:
 * - Rolled-over days come from unused balance in `priorFy`, capped at `policy.maxCarryOverDays`.
 * - Leave days taken on or before the expiry cutoff consume rolled-over days FIRST.
 * - If `policy.enforceExpiryCutoff` is true and referenceDateIso > cutoffIso, unconsumed rolled-over days expire.
 */
function calculateEmployeeFyBalance({
  employee,
  fyKey,
  leaves,
  holidays,
  rollOverPolicy,
  referenceDateIso,
}) {
  const fyMeta = FINANCIAL_YEARS[fyKey];
  const baseEntitled = employee.entitlements?.[fyKey] ?? 20;
  const policy = rollOverPolicy || INITIAL_SEED_DB.rollOverPolicy;

  const getEffectiveLeaveDays = (lv) => {
    if (lv.utilizationStatus === 'REVERSED_UNUSED') return 0;
    if (lv.utilizationStatus === 'PARTIAL_REVERSED' && typeof lv.finalConfirmedDays === 'number') {
      return lv.finalConfirmedDays;
    }
    return lv.days;
  };

  // 1. Compute Roll-Over Granted from Prior FY (if applicable and enabled)
  let priorUnused = 0;
  let rolledOverGranted = 0;
  if (fyMeta?.priorFy) {
    const priorEntitled = employee.entitlements?.[fyMeta.priorFy] ?? 20;
    const priorCommitted = leaves
      .filter(
        (l) =>
          l.employeeId === employee.id &&
          l.fy === fyMeta.priorFy &&
          (l.status === 'APPROVED' || l.status === 'PENDING')
      )
      .reduce((sum, l) => sum + getEffectiveLeaveDays(l), 0);
    priorUnused = Math.max(0, priorEntitled - priorCommitted);
    if (policy.enabled) {
      rolledOverGranted = Math.min(priorUnused, Math.max(0, Number(policy.maxCarryOverDays) || 0));
    }
  }

  const totalEntitled = baseEntitled + rolledOverGranted;
  const cutoffIso = getCutoffIsoForFY(fyKey, policy);
  const holidaySetForFy = new Set(holidays.filter((h) => h.fy === fyKey).map((h) => h.date));

  const fyLeaves = leaves.filter((l) => l.employeeId === employee.id && l.fy === fyKey);
  const approvedLeaves = fyLeaves.filter((l) => l.status === 'APPROVED');
  const pendingLeaves = fyLeaves.filter((l) => l.status === 'PENDING');

  const approvedDays = approvedLeaves.reduce((sum, l) => sum + getEffectiveLeaveDays(l), 0);
  const pendingDays = pendingLeaves.reduce((sum, l) => sum + l.days, 0);
  const committedDays = approvedDays + pendingDays;
  const totalReversedDays = approvedLeaves.reduce((sum, l) => sum + (l.reversedDays || 0), 0);

  // 2. Determine how many committed days occurred on or before the cutoff date (consuming roll-over first)
  let committedOnOrBeforeCutoff = 0;
  [...approvedLeaves, ...pendingLeaves].forEach((lv) => {
    const effectiveDays = getEffectiveLeaveDays(lv);
    if (effectiveDays <= 0) return;
    if (!policy.enforceExpiryCutoff || !cutoffIso) {
      committedOnOrBeforeCutoff += effectiveDays;
    } else {
      const rawBeforeCutoff = countBusinessDaysUpToCutoff(
        lv.startDate,
        lv.endDate,
        cutoffIso,
        holidaySetForFy
      );
      committedOnOrBeforeCutoff += Math.min(effectiveDays, rawBeforeCutoff);
    }
  });

  const rolledOverConsumed = Math.min(rolledOverGranted, committedOnOrBeforeCutoff);
  const unconsumedRollOver = Math.max(0, rolledOverGranted - rolledOverConsumed);

  // 3. Evaluate Expiry against referenceDateIso (defaults to today or booking start date)
  const effectiveRefIso = referenceDateIso || formatLocalDate(new Date());
  const isPastCutoff =
    Boolean(policy.enforceExpiryCutoff) &&
    rolledOverGranted > 0 &&
    Boolean(cutoffIso) &&
    effectiveRefIso > cutoffIso;

  const expiredRollOverDays = isPastCutoff ? unconsumedRollOver : 0;
  const usableRollOverRemaining = isPastCutoff ? 0 : unconsumedRollOver;

  // Base days consumed = total committed minus whatever was covered by rolled-over days
  const baseDaysConsumed = Math.max(0, committedDays - rolledOverConsumed);
  const baseRemaining = Math.max(0, baseEntitled - baseDaysConsumed);

  const usableRemaining = Math.max(0, baseRemaining + usableRollOverRemaining);

  return {
    baseEntitled,
    priorFy: fyMeta?.priorFy || null,
    priorUnused,
    rolledOverGranted,
    rolledOverConsumed,
    usableRollOverRemaining,
    expiredRollOverDays,
    totalEntitled,
    approvedDays,
    pendingDays,
    totalReversedDays,
    remaining: usableRemaining,
    cutoffIso,
    cutoffLabel: formatCutoffLabel(fyKey, policy),
    isPastCutoff,
  };
}

function rangesOverlap(s1, e1, s2, e2) {
  return s1 <= e2 && s2 <= e1;
}

/**
 * Checks whether a YYYY-MM-DD date range overlaps any day in December (month 12).
 */
function rangeIncludesDecember(startStr, endStr) {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  if (!start || !end || end < start) return false;
  const cur = new Date(start);
  while (cur <= end) {
    if (cur.getMonth() === 11) return true; // 0-indexed: 11 === December
    cur.setDate(cur.getDate() + 1);
  }
  return false;
}

/**
 * Parses CSV text into an array of row objects using the header line.
 */
function parseCsvRows(csvText) {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? '';
    });
    return obj;
  });
}

function parseBooleanFlag(val) {
  if (typeof val === 'boolean') return val;
  const norm = String(val ?? '').trim().toLowerCase();
  return ['yes', 'y', 'true', '1', 'hod', 'head', 'lead'].includes(norm);
}

function nowStamp() {
  const now = new Date();
  return `${formatLocalDate(now)} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

/**
 * Validates and migrates any persisted localStorage state so missing arrays/keys
 * never crash the application.
 */
function sanitizeDatabase(raw) {
  if (!raw || typeof raw !== 'object' || ![4, 5].includes(raw.schemaVersion)) return INITIAL_SEED_DB;
  return {
    ...INITIAL_SEED_DB,
    ...raw,
    schemaVersion: 5,
    rollOverPolicy: {
      ...INITIAL_SEED_DB.rollOverPolicy,
      ...(raw.rollOverPolicy || {}),
    },
    bookingWindowPolicy: {
      ...INITIAL_SEED_DB.bookingWindowPolicy,
      ...(raw.bookingWindowPolicy || {}),
    },
    holidays: Array.isArray(raw.holidays) ? raw.holidays : INITIAL_SEED_DB.holidays,
    departments: Array.isArray(raw.departments) ? raw.departments : INITIAL_SEED_DB.departments,
    units: Array.isArray(raw.units) ? raw.units : INITIAL_SEED_DB.units,
    teams: Array.isArray(raw.teams) ? raw.teams : INITIAL_SEED_DB.teams,
    employees: Array.isArray(raw.employees) ? raw.employees : INITIAL_SEED_DB.employees,
    leaves: Array.isArray(raw.leaves) ? raw.leaves : INITIAL_SEED_DB.leaves,
    notifications: Array.isArray(raw.notifications) ? raw.notifications : INITIAL_SEED_DB.notifications,
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : INITIAL_SEED_DB.auditLogs,
  };
}

class PlannerErrorBoundary extends React.Component<{ children?: React.ReactNode }, { hasError: boolean; errorMessage: string }> {
  constructor(props: { children?: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-rose-700 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="w-6 h-6" />
              <h2 className="text-base font-bold">Application Recovery Boundary</h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              An unexpected error occurred: <code className="text-rose-300">{this.state.errorMessage}</code>
            </p>
            <button
              onClick={() => {
                localStorage.removeItem(STORAGE_KEY);
                window.location.reload();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white"
            >
              Reset Local Database & Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// MAIN FULL-STACK REACT APPLICATION
// ============================================================================

function AnnualLeavePlannerApp() {
  const { user, employee } = useAuth();
  const [db, setDb] = useState<any>(INITIAL_SEED_DB);
  const [hydrated, setHydrated] = useState(false);
  // Tracks the last snapshot JSON we saved (or loaded) so we only persist real
  // changes and never echo back the just-hydrated state. Tied to data origin,
  // not to effect-run counts (robust under StrictMode double-invoke).
  const lastSavedJson = useRef<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  // Hydrate operational state from Supabase (workspace_state snapshot).
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const { data, error: loadError } = await supabase
        .from('workspace_state')
        .select('data')
        .eq('id', 1)
        .maybeSingle();
      if (cancelled) return;
      if (loadError) {
        console.error('Failed to load workspace:', loadError);
      }
      if (data?.data) {
        const loaded = sanitizeDatabase(data.data);
        lastSavedJson.current = JSON.stringify(loaded);
        setDb(loaded);
      } else if (user) {
        // First run: seed from defaults and promote the signing-in user to ADMIN.
        const seeded = sanitizeDatabase(INITIAL_SEED_DB);
        const me = employee || {
          id: user.id,
          staffId: `STF-${user.id.slice(0, 6)}`,
          name: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || 'Admin',
          email: user.email || '',
          role: 'ADMIN',
          title: 'Workspace Admin',
          deptId: seeded.departments[0]?.id || '',
          unitId: '',
          teamId: '',
          avatarColor: 'bg-indigo-600',
          entitlements: { FY2026: 20, FY2027: 20 },
        };
        seeded.employees = [me, ...seeded.employees.filter((e) => e.id !== me.id)];
        const { error: seedError } = await supabase.from('workspace_state').upsert({ id: 1, data: seeded });
        if (cancelled) return;
        if (seedError) {
          console.error('Failed to seed workspace:', seedError);
          setInitError(seedError.message || 'Could not save initial workspace. Check RLS policies.');
        } else {
          lastSavedJson.current = JSON.stringify(seeded);
        }
        setDb(seeded);
      }
      if (!cancelled) setHydrated(true);
    }
    hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Keep currentUserId aligned with the authenticated employee.
  useEffect(() => {
    if (employee?.id) setCurrentUserId(employee.id);
  }, [employee?.id]);

  // Ensure the authenticated employee exists in the workspace snapshot.
  useEffect(() => {
    if (!hydrated || !employee?.id) return;
    setDb((prev) => {
      if (prev.employees.some((e) => e.id === employee.id)) return prev;
      const newEmp = {
        id: employee.id,
        staffId: employee.staff_id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
        title: employee.title || '',
        deptId: employee.dept_id || prev.departments[0]?.id || '',
        unitId: employee.unit_id || '',
        teamId: employee.team_id || '',
        avatarColor: employee.avatar_color || 'bg-indigo-600',
        entitlements: employee.entitlements || { FY2026: 20, FY2027: 20 },
      };
      return { ...prev, employees: [...prev.employees, newEmp] };
    });
  }, [hydrated, employee]);

  // Persist operational state back to Supabase (debounced, change-gated).
  useEffect(() => {
    if (!hydrated) return;
    const serialized = JSON.stringify(db);
    if (serialized === lastSavedJson.current) return;
    const handle = setTimeout(async () => {
      lastSavedJson.current = serialized;
      const { error } = await supabase
        .from('workspace_state')
        .upsert({ id: 1, data: db, updated_at: new Date().toISOString() });
      if (error) {
        lastSavedJson.current = null; // allow retry on next change
        console.error('Failed to persist workspace:', error);
      }
    }, 800);
    return () => clearTimeout(handle);
  }, [db, hydrated]);

  // Active Authenticated Session State
  const [currentUserId, setCurrentUserId] = useState('emp-1'); // Default: Seyi Adewale (Dev Admin)
  const [selectedFY, setSelectedFY] = useState('FY2026');
  const [activeTab, setActiveTab] = useState('calendar');

  // Editable Org Name Inline State (Dev Admin only)
  const [isEditingOrg, setIsEditingOrg] = useState(false);
  const [orgInput, setOrgInput] = useState(db.orgName);

  // Full-Stack API & Network Traffic Log
  const [apiLogs, setApiLogs] = useState([
    {
      id: 'req-init-1',
      timestamp: nowStamp(),
      method: 'GET',
      endpoint: '/api/v1/bootstrap/session',
      status: 200,
      role: 'ADMIN',
      latencyMs: 16,
      requestBody: null,
      responseSummary: 'Hydrated Jan-Dec FY2026/FY2027 Organization graph & Roll-Over Policy.',
    },
  ]);
  const [showApiDrawer, setShowApiDrawer] = useState(false);
  const [showBlueprintModal, setShowBlueprintModal] = useState(false);
  const [showRoleCentreModal, setShowRoleCentreModal] = useState(false);

  // Notifications & Toast Feedback
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [toast, setToast] = useState(null);

  // Calendar Navigation & Filters (Month 11 = December in Jan-Dec FY2026)
  const [calendarMonthIndex, setCalendarMonthIndex] = useState(11);
  const [showPendingOnCalendar, setShowPendingOnCalendar] = useState(true);
  const [filterDeptId, setFilterDeptId] = useState('ALL');
  const [filterUnitId, setFilterUnitId] = useState('ALL');

  // Booking Modal State
  const [showBookModal, setShowBookModal] = useState(false);
  const [bookStart, setBookStart] = useState('2026-12-17');
  const [bookEnd, setBookEnd] = useState('2026-12-21');
  const [bookReason, setBookReason] = useState('');

  // Decline Modal State (Mandatory Rejection Reason)
  const [declineTargetLeave, setDeclineTargetLeave] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  // Post-Leave Confirmation Modal State (Employee on/after Start Date; Manager on/after End Date)
  const [confirmModalState, setConfirmModalState] = useState(null); // { leave, party: 'EMPLOYEE' | 'MANAGER' }
  const [confirmProceeded, setConfirmProceeded] = useState(true);
  const [confirmDaysInput, setConfirmDaysInput] = useState(0);
  const [confirmNotes, setConfirmNotes] = useState('');

  const currentUser = useMemo(
    () => db.employees.find((e) => e.id === currentUserId) || db.employees[0],
    [db.employees, currentUserId]
  );

  useEffect(() => {
    setFilterDeptId('ALL');
    setFilterUnitId('ALL');
    setIsEditingOrg(false);
    if (currentUser.role === 'EMPLOYEE' && ['approvals', 'admin', 'hr-ops'].includes(activeTab)) {
      setActiveTab('calendar');
    }
    if (currentUser.role !== 'ADMIN' && activeTab === 'admin') {
      setActiveTab('calendar');
    }
    if (currentUser.role !== 'HR' && activeTab === 'hr-ops') {
      setActiveTab('calendar');
    }
    if (['HOD', 'UNIT_HEAD', 'TEAM_LEAD'].includes(currentUser.role) && ['admin', 'hr-ops'].includes(activeTab)) {
      setActiveTab('approvals');
    }
  }, [currentUserId]);

  const triggerToast = useCallback((type, title, message) => {
    setToast({ type, title, message });
    setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 5500);
  }, []);

  // Surface any workspace-init (seed) failure once the toast dispatcher exists.
  useEffect(() => {
    if (initError) {
      triggerToast('ERROR', 'Workspace Init Failed', initError);
      setInitError(null);
    }
  }, [initError, triggerToast]);

  // ============================================================================
  // SIMULATED FULL-STACK REST API CLIENT (`apiClient`)
  // Logs every mutation/query with HTTP status, RBAC verification & latency
  // ============================================================================
  const apiClient = useCallback(
    ({ method, endpoint, allowedRoles, payload, handler }) => {
      const latencyMs = Math.floor(14 + Math.random() * 28);
      if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
        const errRes = {
          error: '403_FORBIDDEN',
          message: `RBAC Middleware rejected ${currentUser.role} on ${endpoint}`,
        };
        setApiLogs((prev) => [
          {
            id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowStamp(),
            method,
            endpoint,
            status: 403,
            role: currentUser.role,
            latencyMs,
            requestBody: payload || null,
            responseSummary: JSON.stringify(errRes),
          },
          ...prev,
        ]);
        triggerToast('ERROR', '403 Forbidden (RBAC)', errRes.message);
        return { ok: false, status: 403, data: errRes };
      }

      const result = handler();
      const status = result?.status || 200;
      setApiLogs((prev) => [
        {
          id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowStamp(),
          method,
          endpoint,
          status,
          role: currentUser.role,
          latencyMs,
          requestBody: payload || null,
          responseSummary: result?.summary || `${status} OK`,
        },
        ...prev,
      ]);
      return { ok: status < 400, status, data: result?.data };
    },
    [currentUser.role, triggerToast]
  );

  // Built-in Live Diagnostics / Integrity Self-Test Check
  const diagnostics = useMemo(() => {
    const issues = [];
    const deptIds = new Set(db.departments.map((d) => d.id));
    const unitIds = new Set(db.units.map((u) => u.id));
    const teamIds = new Set(db.teams.map((t) => t.id));

    db.employees.forEach((e) => {
      if (!deptIds.has(e.deptId) || !unitIds.has(e.unitId) || !teamIds.has(e.teamId)) {
        issues.push(`Orphan hierarchy reference on ${e.name}`);
      }
      if (!ROLE_DEFINITIONS[e.role]) {
        issues.push(`Invalid role ${e.role} on ${e.name}`);
      }
    });

    db.leaves.forEach((l) => {
      if (l.endDate < l.startDate) {
        issues.push(`Inverted date range on leave ${l.id}`);
      }
    });

    return {
      healthy: issues.length === 0,
      count: issues.length,
      issues,
    };
  }, [db]);

  // ============================================================================
  // AUTOMATED LEAVE TRIGGER ENGINE (START DATE -> EMPLOYEE, END DATE -> LEAD/UNIT HEAD)
  // Evaluates against active reference date (live clock or Dev Admin QA simulated date)
  // ============================================================================
  const activeReferenceIso = useMemo(
    () => db.bookingWindowPolicy?.simulatedTodayIso || formatLocalDate(new Date()),
    [db.bookingWindowPolicy]
  );

  useEffect(() => {
    const generatedNotifs = [];
    const generatedAudits = [];
    let hasChanges = false;

    const updatedLeaves = db.leaves.map((lv) => {
      if (lv.status !== 'APPROVED') return lv;
      if (['RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED'].includes(lv.utilizationStatus)) {
        return lv;
      }

      const emp = db.employees.find((e) => e.id === lv.employeeId);
      if (!emp) return lv;

      let nextLv = { ...lv };
      const stamp = nowStamp();

      // Trigger 1: On or after booked Start Date -> Notify Employee via Email & Next Login
      if (activeReferenceIso >= lv.startDate && !lv.startNotifiedAt && !lv.employeeConfirm) {
        hasChanges = true;
        nextLv.startNotifiedAt = stamp;
        if (!nextLv.utilizationStatus || nextLv.utilizationStatus === 'AWAITING_START_TRIGGER') {
          nextLv.utilizationStatus = 'DUE_EMPLOYEE';
        }
        generatedNotifs.push({
          id: `notif-start-${lv.id}-${Date.now()}`,
          recipientId: emp.id,
          type: 'WARNING',
          title: 'Action Required: Confirm Leave Commencement',
          message: `[Email + In-App] Your booked leave (${lv.startDate} to ${lv.endDate}, ${lv.days} days) has reached its start date. Please confirm whether you proceeded on leave as planned and the number of days absent.`,
          time: stamp,
          read: false,
        });
        generatedAudits.push({
          id: `aud-start-${lv.id}-${Date.now()}`,
          timestamp: stamp,
          actor: 'SYSTEM_SCHEDULER',
          action: 'LEAVE_START_CONFIRMATION_TRIGGERED',
          target: `${emp.name} (${lv.id})`,
          details: `Dispatched email & next-login confirmation prompt on start date ${lv.startDate}.`,
        });
      }

      // Trigger 2: At expiration (on or after End Date) -> Notify Team Lead & Unit Head
      if (activeReferenceIso >= lv.endDate && !lv.expiryNotifiedAt && !lv.managerConfirm) {
        hasChanges = true;
        nextLv.expiryNotifiedAt = stamp;
        if (nextLv.utilizationStatus !== 'DISCREPANCY_FLAGGED') {
          nextLv.utilizationStatus = nextLv.employeeConfirm ? 'DUE_MANAGER' : 'DUE_BOTH';
        }
        const teamObj = db.teams.find((t) => t.id === emp.teamId);
        const unitObj = db.units.find((u) => u.id === emp.unitId);
        const approverIds = new Set(
          [teamObj?.teamLeadId, unitObj?.unitHeadId].filter((id) => id && id !== emp.id)
        );
        approverIds.forEach((mgrId) => {
          generatedNotifs.push({
            id: `notif-exp-${lv.id}-${mgrId}-${Date.now()}`,
            recipientId: mgrId,
            type: 'WARNING',
            title: 'Action Required: Confirm Staff Leave Utilization',
            message: `[Email + In-App] ${emp.name}'s booked leave (${lv.startDate} to ${lv.endDate}, ${lv.days} days) has expired. Please confirm absence from work and actual days taken.`,
            time: stamp,
            read: false,
          });
        });
        generatedAudits.push({
          id: `aud-exp-${lv.id}-${Date.now()}`,
          timestamp: stamp,
          actor: 'SYSTEM_SCHEDULER',
          action: 'LEAVE_EXPIRY_MANAGER_TRIGGERED',
          target: `${emp.name} (${lv.id})`,
          details: `Dispatched Team Lead / Unit Head utilization confirmation prompt at expiration (${lv.endDate}).`,
        });
      }

      return nextLv;
    });

    if (hasChanges) {
      setDb((prev) => ({
        ...prev,
        leaves: updatedLeaves,
        notifications: [...generatedNotifs, ...prev.notifications],
        auditLogs: [...generatedAudits, ...prev.auditLogs],
      }));
    }
  }, [activeReferenceIso, db.leaves, db.employees, db.teams, db.units]);

  const fyHolidayDatesSet = useMemo(
    () => new Set(db.holidays.filter((h) => h.fy === selectedFY).map((h) => h.date)),
    [db.holidays, selectedFY]
  );

  // Role-based visibility isolation:
  // - ADMIN / HR: Org-wide visibility
  // - HOD: All units & teams within assigned Department
  // - UNIT_HEAD / TEAM_LEAD / EMPLOYEE: Assigned Unit only
  const visibleEmployees = useMemo(() => {
    if (['ADMIN', 'HR'].includes(currentUser.role)) return db.employees;
    if (currentUser.role === 'HOD') {
      return db.employees.filter((e) => e.deptId === currentUser.deptId);
    }
    return db.employees.filter((e) => e.unitId === currentUser.unitId);
  }, [db.employees, currentUser]);

  const visibleLeaves = useMemo(() => {
    const visibleEmpIds = new Set(visibleEmployees.map((e) => e.id));
    return db.leaves.filter((lv) => lv.fy === selectedFY && visibleEmpIds.has(lv.employeeId));
  }, [db.leaves, visibleEmployees, selectedFY]);

  const actionableApprovals = useMemo(() => {
    if (!['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'].includes(currentUser.role)) return [];
    return db.leaves
      .filter((lv) => {
        if (lv.fy !== selectedFY) return false;
        const emp = db.employees.find((e) => e.id === lv.employeeId);
        if (!emp) return false;
        if (currentUser.role === 'HR') return true;
        if (emp.id === currentUser.id) return false;
        if (currentUser.role === 'HOD') return emp.deptId === currentUser.deptId;
        if (currentUser.role === 'UNIT_HEAD') return emp.unitId === currentUser.unitId;
        if (currentUser.role === 'TEAM_LEAD') return emp.teamId === currentUser.teamId;
        return false;
      })
      .sort((a, b) => (a.status === 'PENDING' && b.status !== 'PENDING' ? -1 : 1));
  }, [db.leaves, db.employees, currentUser, selectedFY]);

  const pendingApprovalsCount = useMemo(
    () => actionableApprovals.filter((lv) => lv.status === 'PENDING').length,
    [actionableApprovals]
  );

  // Leaves requiring post-leave confirmation or discrepancy review for the active user
  const myDueLeaveConfirmations = useMemo(() => {
    return db.leaves.filter((lv) => {
      if (lv.employeeId !== currentUser.id || lv.status !== 'APPROVED') return false;
      if (['RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED'].includes(lv.utilizationStatus)) return false;
      return activeReferenceIso >= lv.startDate || lv.utilizationStatus === 'DISCREPANCY_FLAGGED';
    });
  }, [db.leaves, currentUser.id, activeReferenceIso]);

  const managerDueLeaveConfirmations = useMemo(() => {
    if (!['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'].includes(currentUser.role)) return [];
    return db.leaves.filter((lv) => {
      if (lv.status !== 'APPROVED') return false;
      if (['RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED'].includes(lv.utilizationStatus)) return false;
      if (activeReferenceIso < lv.endDate && lv.utilizationStatus !== 'DISCREPANCY_FLAGGED') return false;
      const emp = db.employees.find((e) => e.id === lv.employeeId);
      if (!emp || emp.id === currentUser.id) return false;
      if (currentUser.role === 'HR') return true;
      if (currentUser.role === 'HOD') return emp.deptId === currentUser.deptId;
      if (currentUser.role === 'UNIT_HEAD') return emp.unitId === currentUser.unitId;
      if (currentUser.role === 'TEAM_LEAD') return emp.teamId === currentUser.teamId;
      return false;
    });
  }, [db.leaves, db.employees, currentUser, activeReferenceIso]);

  // Entitlement Balance Calculation for Current User (Includes Roll-Over & Expiry Cutoff)
  const userBalance = useMemo(() => {
    const todayIso = db.bookingWindowPolicy?.simulatedTodayIso || formatLocalDate(new Date());
    const fyMeta = FINANCIAL_YEARS[selectedFY];
    const refIso = todayIso < fyMeta.start ? fyMeta.start : todayIso;
    return calculateEmployeeFyBalance({
      employee: currentUser,
      fyKey: selectedFY,
      leaves: db.leaves,
      holidays: db.holidays,
      rollOverPolicy: db.rollOverPolicy,
      referenceDateIso: refIso,
    });
  }, [currentUser, selectedFY, db.leaves, db.holidays, db.rollOverPolicy, db.bookingWindowPolicy]);

  // Evaluate Next-FY Booking Window (ISO Week 47 rule / Admin-configured week)
  const bookingWindowStatus = useMemo(
    () => evaluateNextFyBookingWindow(selectedFY, db.bookingWindowPolicy),
    [selectedFY, db.bookingWindowPolicy]
  );

  // Live Booking Preview (Evaluates Roll-Over Expiry & December Restriction relative to requested dates)
  const bookingPreview = useMemo(() => {
    const fyBounds = FINANCIAL_YEARS[selectedFY];
    const days = countBusinessDays(bookStart, bookEnd, fyHolidayDatesSet);
    const outOfFyBounds =
      !bookStart || !bookEnd || bookStart < fyBounds.start || bookEnd > fyBounds.end || bookEnd < bookStart;
    const blockedByDecemberRule =
      !outOfFyBounds &&
      Boolean(db.bookingWindowPolicy?.blockDecemberBooking) &&
      rangeIncludesDecember(bookStart, bookEnd);

    const balanceAtBookingDate = calculateEmployeeFyBalance({
      employee: currentUser,
      fyKey: selectedFY,
      leaves: db.leaves,
      holidays: db.holidays,
      rollOverPolicy: db.rollOverPolicy,
      referenceDateIso: bookStart || fyBounds.start,
    });

    // If booking spans across the cutoff date, verify pre-cutoff vs post-cutoff allowance
    let allowedForRequestedRange = balanceAtBookingDate.remaining;
    if (
      !outOfFyBounds &&
      db.rollOverPolicy.enabled &&
      db.rollOverPolicy.enforceExpiryCutoff &&
      balanceAtBookingDate.cutoffIso &&
      bookStart <= balanceAtBookingDate.cutoffIso &&
      bookEnd > balanceAtBookingDate.cutoffIso
    ) {
      const preCutoffDays = countBusinessDaysUpToCutoff(
        bookStart,
        bookEnd,
        balanceAtBookingDate.cutoffIso,
        fyHolidayDatesSet
      );
      const postCutoffDays = days - preCutoffDays;
      const rollOverUsableInBooking = Math.min(balanceAtBookingDate.usableRollOverRemaining, preCutoffDays);
      const baseDaysAvailable = Math.max(
        0,
        balanceAtBookingDate.remaining - balanceAtBookingDate.usableRollOverRemaining
      );
      const validPre = preCutoffDays <= rollOverUsableInBooking + baseDaysAvailable;
      const baseLeftAfterPre = Math.max(
        0,
        baseDaysAvailable - Math.max(0, preCutoffDays - rollOverUsableInBooking)
      );
      const validPost = postCutoffDays <= baseLeftAfterPre;
      if (!validPre || !validPost) {
        allowedForRequestedRange = rollOverUsableInBooking + baseDaysAvailable;
      }
    }

    if (outOfFyBounds || days <= 0) {
      return {
        days,
        outOfFyBounds,
        blockedByDecemberRule: false,
        overlaps: [],
        balanceAtBookingDate,
        allowedForRequestedRange,
      };
    }

    const overlaps = db.leaves
      .filter((lv) => {
        if (lv.fy !== selectedFY) return false;
        if (lv.status === 'DECLINED') return false;
        if (lv.employeeId === currentUser.id) return false;
        const peer = db.employees.find((e) => e.id === lv.employeeId);
        if (!peer) return false;
        if (peer.unitId !== currentUser.unitId) return false;
        return rangesOverlap(bookStart, bookEnd, lv.startDate, lv.endDate);
      })
      .map((lv) => {
        const peer = db.employees.find((e) => e.id === lv.employeeId);
        const peerTeam = db.teams.find((t) => t.id === peer?.teamId);
        return {
          leaveId: lv.id,
          peerName: peer?.name || 'Colleague',
          teamName: peerTeam?.name || 'Same Unit',
          sameTeam: peer?.teamId === currentUser.teamId,
          startDate: lv.startDate,
          endDate: lv.endDate,
          status: lv.status,
        };
      });

    return {
      days,
      outOfFyBounds: false,
      blockedByDecemberRule,
      overlaps,
      balanceAtBookingDate,
      allowedForRequestedRange,
    };
  }, [
    bookStart,
    bookEnd,
    selectedFY,
    fyHolidayDatesSet,
    db.leaves,
    db.employees,
    db.teams,
    db.holidays,
    db.rollOverPolicy,
    db.bookingWindowPolicy,
    currentUser,
  ]);

  // ============================================================================
  // FULL-STACK API ACTION HANDLERS
  // ============================================================================

  const handleSaveOrgName = () => {
    const trimmed = orgInput.trim();
    if (!trimmed) return;
    apiClient({
      method: 'PATCH',
      endpoint: '/api/v1/admin/organization',
      allowedRoles: ['ADMIN'],
      payload: { name: trimmed },
      handler: () => {
        const oldName = db.orgName;
        setDb((prev) => ({
          ...prev,
          orgName: trimmed,
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (${currentUser.role})`,
              action: 'ORG_NAME_UPDATED',
              target: 'Organization Root',
              details: `Renamed organization from "${oldName}" to "${trimmed}".`,
            },
            ...prev.auditLogs,
          ],
        }));
        setIsEditingOrg(false);
        triggerToast('SUCCESS', 'Organization Renamed', `Organization updated to "${trimmed}".`);
        return { status: 200, summary: `Organization renamed to "${trimmed}"` };
      },
    });
  };

  const handleSubmitLeave = (e) => {
    e.preventDefault();
    if (!bookingWindowStatus.isOpen) {
      triggerToast(
        'ERROR',
        `Next-FY Booking Locked Until Week ${bookingWindowStatus.openingWeek}`,
        `${selectedFY} booking opens in ISO Week ${bookingWindowStatus.openingWeek} (${bookingWindowStatus.openingDateLabel}). Current week: Week ${bookingWindowStatus.currentIsoWeek}.`
      );
      return;
    }
    if (bookingPreview.outOfFyBounds || bookingPreview.days <= 0) {
      triggerToast('ERROR', 'Invalid Date Selection', `Choose valid business dates inside ${selectedFY} (Jan–Dec).`);
      return;
    }
    if (bookingPreview.blockedByDecemberRule) {
      triggerToast(
        'ERROR',
        'December Leave Booking Restricted',
        'System Admin policy currently prevents annual leave bookings in December.'
      );
      return;
    }
    if (bookingPreview.days > bookingPreview.allowedForRequestedRange) {
      triggerToast(
        'ERROR',
        'Insufficient Entitled / Unexpired Days',
        `Requested ${bookingPreview.days} days, but only ${bookingPreview.allowedForRequestedRange} valid days remain for those dates.`
      );
      return;
    }

    const selfOverlap = db.leaves.some(
      (lv) =>
        lv.employeeId === currentUser.id &&
        lv.fy === selectedFY &&
        lv.status !== 'DECLINED' &&
        rangesOverlap(bookStart, bookEnd, lv.startDate, lv.endDate)
    );
    if (selfOverlap) {
      triggerToast('ERROR', 'Duplicate Date Range', 'You already have an approved or pending leave in these dates.');
      return;
    }

    apiClient({
      method: 'POST',
      endpoint: '/api/v1/leaves',
      allowedRoles: ['ADMIN', 'HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE'],
      payload: { fy: selectedFY, startDate: bookStart, endDate: bookEnd, days: bookingPreview.days },
      handler: () => {
        const hasConflict = bookingPreview.overlaps.length > 0;
        const conflictDetails = bookingPreview.overlaps.map(
          (o) => `${o.peerName} (${o.teamName}: ${o.startDate} to ${o.endDate} [${o.status}])`
        );
        const stamp = nowStamp();
        const newLeave = {
          id: `lv-${Date.now().toString().slice(-4)}`,
          employeeId: currentUser.id,
          fy: selectedFY,
          startDate: bookStart,
          endDate: bookEnd,
          days: bookingPreview.days,
          reason: bookReason.trim() || 'Annual Leave',
          status: 'PENDING',
          hasConflict,
          conflictDetails,
          overrideApproved: false,
          decisionBy: null,
          decisionReason: '',
          submittedAt: stamp,
          decidedAt: null,
          employeeConfirm: null,
          managerConfirm: null,
          utilizationStatus: 'NOT_APPLICABLE',
          finalConfirmedDays: null,
          reversedDays: 0,
        };

        const teamObj = db.teams.find((t) => t.id === currentUser.teamId);
        const unitObj = db.units.find((u) => u.id === currentUser.unitId);
        const deptObj = db.departments.find((d) => d.id === currentUser.deptId);

        const approverIds = new Set(
          [teamObj?.teamLeadId, unitObj?.unitHeadId, deptObj?.hodId].filter(
            (id) => id && id !== currentUser.id
          )
        );

        const newNotifications = [];
        if (hasConflict) {
          newNotifications.push({
            id: `notif-${Date.now()}-self`,
            recipientId: currentUser.id,
            type: 'WARNING',
            title: 'Team/Unit Overlap Alert',
            message: `Your leave (${bookStart} to ${bookEnd}) overlaps with ${bookingPreview.overlaps
              .map((o) => o.peerName)
              .join(', ')}. Flagged for Team Lead & Unit Head override.`,
            time: stamp,
            read: false,
          });
        }

        approverIds.forEach((appId) => {
          newNotifications.push({
            id: `notif-${Date.now()}-${appId}`,
            recipientId: appId,
            type: hasConflict ? 'WARNING' : 'INFO',
            title: hasConflict ? 'Overlap-Flagged Leave Request' : 'New Annual Leave Request',
            message: hasConflict
              ? `${currentUser.name} booked ${bookStart} to ${bookEnd}, overlapping with ${bookingPreview.overlaps
                  .map((o) => o.peerName)
                  .join(', ')}.`
              : `${currentUser.name} submitted ${newLeave.days} days annual leave (${bookStart} to ${bookEnd}).`,
            time: stamp,
            read: false,
          });
        });

        setDb((prev) => ({
          ...prev,
          leaves: [newLeave, ...prev.leaves],
          notifications: [...newNotifications, ...prev.notifications],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: stamp,
              actor: `${currentUser.name} (${currentUser.role})`,
              action: hasConflict ? 'OVERLAP_FLAGGED_SUBMISSION' : 'LEAVE_SUBMITTED',
              target: `${currentUser.name} (${newLeave.id})`,
              details: hasConflict
                ? `Submitted ${newLeave.days} days (${bookStart} to ${bookEnd}) with overlap conflict: ${conflictDetails.join('; ')}`
                : `Submitted ${newLeave.days} business days (${bookStart} to ${bookEnd}) for ${selectedFY}.`,
            },
            ...prev.auditLogs,
          ],
        }));

        setShowBookModal(false);
        setBookReason('');

        // Email notifications (fire-and-forget; in-app notifications already created above).
        approverIds.forEach((appId) => {
          const approver = db.employees.find((e) => e.id === appId);
          if (approver?.email) {
            void notifyLeaveSubmitted(approver.email, currentUser.name, selectedFY, bookStart, bookEnd, newLeave.days);
          }
        });
        if (currentUser.email) {
          void notifyLeaveSubmitted(currentUser.email, currentUser.name, selectedFY, bookStart, bookEnd, newLeave.days);
        }

        if (hasConflict) {
          triggerToast(
            'WARNING',
            'Overlap Detected & Flagged',
            `Overlaps with ${bookingPreview.overlaps.length} colleague(s) in your Team/Unit. Routed to Team Lead / Unit Head for override.`
          );
        } else {
          triggerToast(
            'SUCCESS',
            'Leave Booking Submitted',
            `${newLeave.days} business days submitted for ${selectedFY}.`
          );
        }

        return {
          status: 201,
          summary: `Created ${newLeave.id} (hasConflict=${hasConflict})`,
        };
      },
    });
  };

  const handleWithdrawPendingLeave = (leave) => {
    apiClient({
      method: 'DELETE',
      endpoint: `/api/v1/leaves/${leave.id}`,
      allowedRoles: ['ADMIN', 'HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE'],
      payload: { leaveId: leave.id },
      handler: () => {
        setDb((prev) => ({
          ...prev,
          leaves: prev.leaves.filter((l) => l.id !== leave.id),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (${currentUser.role})`,
              action: 'LEAVE_WITHDRAWN',
              target: `${currentUser.name} (${leave.id})`,
              details: `Withdrew pending leave request (${leave.startDate} to ${leave.endDate}, ${leave.days} days).`,
            },
            ...prev.auditLogs,
          ],
        }));
        triggerToast('INFO', 'Pending Request Withdrawn', `Restored ${leave.days} days to your ${selectedFY} balance.`);
        return { status: 200, summary: `Withdrew pending request ${leave.id}` };
      },
    });
  };

  const handleApproveLeave = (leave) => {
    const emp = db.employees.find((e) => e.id === leave.employeeId);
    apiClient({
      method: 'POST',
      endpoint: `/api/v1/leaves/${leave.id}/decision`,
      allowedRoles: ['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'],
      payload: { decision: 'APPROVED', overrideConflict: leave.hasConflict },
      handler: () => {
        const stamp = nowStamp();
        const isOverride = leave.hasConflict;

        setDb((prev) => ({
          ...prev,
          leaves: prev.leaves.map((item) =>
            item.id === leave.id
              ? {
                  ...item,
                  status: 'APPROVED',
                  overrideApproved: isOverride,
                  decisionBy: `${currentUser.name} (${currentUser.role})`,
                  decidedAt: stamp,
                  utilizationStatus: 'AWAITING_START_TRIGGER',
                }
              : item
          ),
          notifications: [
            {
              id: `notif-${Date.now()}`,
              recipientId: leave.employeeId,
              type: 'SUCCESS',
              title: isOverride ? 'Leave Approved (Conflict Overridden)' : 'Annual Leave Approved',
              message: `Your leave (${leave.startDate} to ${leave.endDate}) was approved by ${currentUser.name}.`,
              time: stamp,
              read: false,
            },
            ...prev.notifications,
          ],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: stamp,
              actor: `${currentUser.name} (${currentUser.role})`,
              action: isOverride ? 'CONFLICT_OVERRIDE_APPROVED' : 'LEAVE_APPROVED',
              target: `${emp?.name} (${leave.id})`,
              details: isOverride
                ? `Overrode Team/Unit overlap conflict and approved ${leave.days} days (${leave.startDate} to ${leave.endDate}).`
                : `Approved ${leave.days} days (${leave.startDate} to ${leave.endDate}).`,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast(
          'SUCCESS',
          isOverride ? 'Conflict Overridden & Approved' : 'Leave Approved',
          `${emp?.name}'s leave is now active on the calendar.`
        );
        if (emp?.email) {
          void notifyLeaveDecided(emp.email, emp.name, 'APPROVED', leave.startDate, leave.endDate);
        }
        return { status: 200, summary: `Approved ${leave.id} (override=${isOverride})` };
      },
    });
  };

  const handleConfirmDecline = (e) => {
    e.preventDefault();
    if (!declineTargetLeave) return;
    const trimmedReason = declineReason.trim();
    if (!trimmedReason) {
      triggerToast('ERROR', 'Rejection Reason Required', 'You must provide a reason for audit & employee notification.');
      return;
    }

    const emp = db.employees.find((e) => e.id === declineTargetLeave.employeeId);
    apiClient({
      method: 'POST',
      endpoint: `/api/v1/leaves/${declineTargetLeave.id}/decision`,
      allowedRoles: ['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'],
      payload: { decision: 'DECLINED', reason: trimmedReason },
      handler: () => {
        const stamp = nowStamp();
        setDb((prev) => ({
          ...prev,
          leaves: prev.leaves.map((item) =>
            item.id === declineTargetLeave.id
              ? {
                  ...item,
                  status: 'DECLINED',
                  decisionBy: `${currentUser.name} (${currentUser.role})`,
                  decisionReason: trimmedReason,
                  decidedAt: stamp,
                }
              : item
          ),
          notifications: [
            {
              id: `notif-${Date.now()}`,
              recipientId: declineTargetLeave.employeeId,
              type: 'ERROR',
              title: 'Annual Leave Declined',
              message: `Your leave (${declineTargetLeave.startDate} to ${declineTargetLeave.endDate}) was declined by ${currentUser.name}. Reason: "${trimmedReason}"`,
              time: stamp,
              read: false,
            },
            ...prev.notifications,
          ],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: stamp,
              actor: `${currentUser.name} (${currentUser.role})`,
              action: 'LEAVE_DECLINED',
              target: `${emp?.name} (${declineTargetLeave.id})`,
              details: `Declined ${declineTargetLeave.days} days (${declineTargetLeave.startDate} to ${declineTargetLeave.endDate}). Reason: "${trimmedReason}"`,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast('INFO', 'Leave Declined', `Rejection reason recorded & sent to ${emp?.name}.`);
        if (emp?.email) {
          void notifyLeaveDecided(emp.email, emp.name, 'DECLINED', declineTargetLeave.startDate, declineTargetLeave.endDate, trimmedReason);
        }
        setDeclineTargetLeave(null);
        setDeclineReason('');
        return { status: 200, summary: `Declined ${declineTargetLeave.id}` };
      },
    });
  };

  // ============================================================================
  // POST-LEAVE UTILIZATION CONFIRMATION & RECONCILIATION HANDLER
  // Rules:
  // 1) Both confirmations negative (0 days) -> Reversed back to outstanding for re-booking.
  // 2) Confirmed days < days booked -> Unspent days reversed back to outstanding.
  // 3) Employee confirmed days != Team Lead/Unit Head confirmed days -> Flagged for both to review & update.
  // ============================================================================
  const openUtilizationModal = (leave, party) => {
    const existing = party === 'EMPLOYEE' ? leave.employeeConfirm : leave.managerConfirm;
    setConfirmModalState({ leave, party });
    setConfirmProceeded(existing ? existing.proceeded : true);
    setConfirmDaysInput(existing ? existing.confirmedDays : leave.days);
    setConfirmNotes(existing?.notes || '');
  };

  const handleSubmitUtilizationConfirmation = (e) => {
    e.preventDefault();
    if (!confirmModalState) return;
    const { leave, party } = confirmModalState;
    const emp = db.employees.find((x) => x.id === leave.employeeId);
    const normalizedDays = confirmProceeded
      ? Math.max(0, Math.min(leave.days, Number(confirmDaysInput) || 0))
      : 0;
    const normalizedProceeded = confirmProceeded && normalizedDays > 0;

    apiClient({
      method: 'POST',
      endpoint: `/api/v1/leaves/${leave.id}/confirm-utilization`,
      allowedRoles: ['ADMIN', 'HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE'],
      payload: {
        party,
        proceeded: normalizedProceeded,
        confirmedDays: normalizedDays,
        notes: confirmNotes.trim(),
      },
      handler: () => {
        const stamp = nowStamp();
        const submissionRecord = {
          proceeded: normalizedProceeded,
          confirmedDays: normalizedDays,
          notes: confirmNotes.trim(),
          by: `${currentUser.name} (${currentUser.role})`,
          at: stamp,
        };

        const empConf = party === 'EMPLOYEE' ? submissionRecord : leave.employeeConfirm;
        const mgrConf = party === 'MANAGER' ? submissionRecord : leave.managerConfirm;

        let utilizationStatus = leave.utilizationStatus;
        let finalConfirmedDays = null;
        let reversedDays = 0;
        let toastPayload = {
          type: 'SUCCESS',
          title: 'Confirmation Recorded',
          message: `Confirmed ${normalizedDays} day(s) of absence.`,
        };
        const newNotifications = [];
        let auditAction = `${party}_UTILIZATION_CONFIRMED`;
        let auditDetails = `${party} confirmed proceeded=${normalizedProceeded}, daysAbsent=${normalizedDays}/${leave.days}.`;

        const teamObj = db.teams.find((t) => t.id === emp?.teamId);
        const unitObj = db.units.find((u) => u.id === emp?.unitId);
        const mgrRecipientIds = Array.from(
          new Set([teamObj?.teamLeadId, unitObj?.unitHeadId].filter((id) => id && id !== emp?.id))
        );

        if (empConf && mgrConf) {
          // Both Employee and Team Lead / Unit Head have submitted confirmations
          if (!empConf.proceeded && !mgrConf.proceeded) {
            // Case 1: Both confirmations negative -> Employee did not proceed as planned; full reversal
            utilizationStatus = 'REVERSED_UNUSED';
            finalConfirmedDays = 0;
            reversedDays = leave.days;
            auditAction = 'LEAVE_REVERSED_UNUSED';
            auditDetails = `Both Employee and Team Lead/Unit Head confirmed leave was not used (0/${leave.days} days). Reversed ${reversedDays} days back to outstanding balance for re-booking.`;
            toastPayload = {
              type: 'INFO',
              title: 'Leave Not Used — Full Balance Reversed',
              message: `Both confirmations negative. All ${reversedDays} days restored to ${emp?.name}'s outstanding balance.`,
            };
            if (emp) {
              newNotifications.push({
                id: `notif-rev-${leave.id}-${Date.now()}`,
                recipientId: emp.id,
                type: 'SUCCESS',
                title: 'Leave Balance Reversed (Unused Leave)',
                message: `Both you and your Team Lead/Unit Head confirmed your leave (${leave.startDate} to ${leave.endDate}) was not taken. All ${reversedDays} days have been reversed back to your outstanding balance to re-book.`,
                time: stamp,
                read: false,
              });
            }
          } else if (empConf.confirmedDays !== mgrConf.confirmedDays) {
            // Case 3: Discrepancy between Employee and Team Lead / Unit Head -> Flag both to review and update
            utilizationStatus = 'DISCREPANCY_FLAGGED';
            auditAction = 'UTILIZATION_DISCREPANCY_FLAGGED';
            auditDetails = `Discrepancy detected on ${leave.id}: Employee confirmed ${empConf.confirmedDays} day(s), while Team Lead/Unit Head confirmed ${mgrConf.confirmedDays} day(s). Flagged for both to review & update.`;
            toastPayload = {
              type: 'WARNING',
              title: 'Confirmation Mismatch Flagged',
              message: `Employee (${empConf.confirmedDays}d) vs Manager (${mgrConf.confirmedDays}d) differ. Both parties flagged to review & update.`,
            };
            if (emp) {
              newNotifications.push({
                id: `notif-disc-emp-${leave.id}-${Date.now()}`,
                recipientId: emp.id,
                type: 'WARNING',
                title: 'Discrepancy Flagged: Review Leave Days',
                message: `Your confirmed absence (${empConf.confirmedDays} days) does not match your Team Lead/Unit Head's confirmation (${mgrConf.confirmedDays} days) for ${leave.startDate}–${leave.endDate}. Please review and update.`,
                time: stamp,
                read: false,
              });
            }
            mgrRecipientIds.forEach((mId) => {
              newNotifications.push({
                id: `notif-disc-mgr-${leave.id}-${mId}-${Date.now()}`,
                recipientId: mId,
                type: 'WARNING',
                title: 'Discrepancy Flagged: Review Staff Leave Days',
                message: `${emp?.name} confirmed ${empConf.confirmedDays} day(s) absent, which differs from Manager confirmation (${mgrConf.confirmedDays} day(s)) for ${leave.startDate}–${leave.endDate}. Please review and update.`,
                time: stamp,
                read: false,
              });
            });
          } else if (empConf.confirmedDays < leave.days) {
            // Case 2: Agreed confirmed days < days booked -> Reverse unspent days to outstanding
            utilizationStatus = 'PARTIAL_REVERSED';
            finalConfirmedDays = empConf.confirmedDays;
            reversedDays = leave.days - empConf.confirmedDays;
            auditAction = 'UNSPENT_LEAVE_DAYS_REVERSED';
            auditDetails = `Both parties confirmed ${finalConfirmedDays} of ${leave.days} booked days used. Reversed ${reversedDays} unspent day(s) back to outstanding balance.`;
            toastPayload = {
              type: 'SUCCESS',
              title: 'Unspent Days Reversed to Balance',
              message: `Confirmed ${finalConfirmedDays}/${leave.days} days used. ${reversedDays} unspent day(s) restored to outstanding balance.`,
            };
            if (emp) {
              newNotifications.push({
                id: `notif-part-${leave.id}-${Date.now()}`,
                recipientId: emp.id,
                type: 'SUCCESS',
                title: 'Unspent Leave Days Reversed',
                message: `${finalConfirmedDays} of ${leave.days} booked days (${leave.startDate} to ${leave.endDate}) were confirmed used. The unspent ${reversedDays} day(s) have been reversed back to your outstanding balance.`,
                time: stamp,
                read: false,
              });
            }
          } else {
            // Case 4: Full utilization confirmed by both parties
            utilizationStatus = 'RECONCILED';
            finalConfirmedDays = leave.days;
            reversedDays = 0;
            auditAction = 'LEAVE_UTILIZATION_RECONCILED';
            auditDetails = `Both Employee and Team Lead/Unit Head confirmed full utilization (${leave.days}/${leave.days} days).`;
            toastPayload = {
              type: 'SUCCESS',
              title: 'Leave Utilization Reconciled',
              message: `Both parties confirmed all ${leave.days} days were utilized as planned.`,
            };
          }
        } else {
          // Only one party has confirmed so far; wait for counterpart
          utilizationStatus = empConf ? 'DUE_MANAGER' : 'DUE_EMPLOYEE';
          toastPayload = {
            type: 'INFO',
            title: 'Confirmation Saved — Awaiting Counterpart',
            message: empConf
              ? `Employee confirmed ${normalizedDays} day(s). Awaiting Team Lead/Unit Head confirmation at expiration.`
              : `Manager confirmed ${normalizedDays} day(s). Awaiting Employee confirmation.`,
          };
        }

        setDb((prev) => ({
          ...prev,
          leaves: prev.leaves.map((item) =>
            item.id === leave.id
              ? {
                  ...item,
                  employeeConfirm: empConf,
                  managerConfirm: mgrConf,
                  utilizationStatus,
                  finalConfirmedDays,
                  reversedDays,
                }
              : item
          ),
          notifications: [...newNotifications, ...prev.notifications],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: stamp,
              actor: `${currentUser.name} (${currentUser.role})`,
              action: auditAction,
              target: `${emp?.name} (${leave.id})`,
              details: auditDetails,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast(toastPayload.type, toastPayload.title, toastPayload.message);
        setConfirmModalState(null);
        return { status: 200, summary: auditDetails };
      },
    });
  };

  const handleResetDemoDatabase = () => {
    const seeded = sanitizeDatabase(INITIAL_SEED_DB);
    if (user) {
      const me = employee || {
        id: user.id,
        staffId: `STF-${user.id.slice(0, 6)}`,
        name: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || 'Admin',
        email: user.email || '',
        role: 'ADMIN',
        title: 'Workspace Admin',
        deptId: seeded.departments[0]?.id || '',
        unitId: '',
        teamId: '',
        avatarColor: 'bg-indigo-600',
        entitlements: { FY2026: 20, FY2027: 20 },
      };
      seeded.employees = [me, ...seeded.employees.filter((e) => e.id !== me.id)];
    }
    setDb(seeded);
    setOrgInput(seeded.orgName);
    setCurrentUserId(user?.id || seeded.employees[0].id);
    void supabase.from('workspace_state').upsert({ id: 1, data: seeded, updated_at: new Date().toISOString() });
    triggerToast('INFO', 'Database Reset', 'Restored default Organization, Roles, and Leave records.');
  };

  // Helper Lookups
  const getDeptName = (id) => db.departments.find((d) => d.id === id)?.name || '—';
  const getUnitName = (id) => db.units.find((u) => u.id === id)?.name || '—';
  const getTeamName = (id) => db.teams.find((t) => t.id === id)?.name || '—';

  const userNotifications = useMemo(
    () => db.notifications.filter((n) => n.recipientId === currentUser.id),
    [db.notifications, currentUser.id]
  );
  const unreadNotifCount = userNotifications.filter((n) => !n.read).length;

  const markAllNotifsRead = () => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.recipientId === currentUser.id ? { ...n, read: true } : n
      ),
    }));
  };

  const roleMeta = ROLE_DEFINITIONS[currentUser.role] || ROLE_DEFINITIONS.EMPLOYEE;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md w-full px-4 pointer-events-none">
          <div
            className={`pointer-events-auto rounded-xl shadow-2xl border p-4 flex items-start gap-3 transition-all ${
              toast.type === 'ERROR'
                ? 'bg-rose-950 text-white border-rose-700'
                : toast.type === 'WARNING'
                ? 'bg-amber-950 text-white border-amber-600'
                : toast.type === 'SUCCESS'
                ? 'bg-emerald-950 text-white border-emerald-700'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toast.type === 'ERROR' && <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />}
            {toast.type === 'WARNING' && <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />}
            {toast.type === 'SUCCESS' && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />}
            {toast.type === 'INFO' && <Sparkles className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />}
            <div className="flex-1 text-sm">
              <p className="font-semibold">{toast.title}</p>
              <p className="text-slate-200 text-xs mt-0.5 leading-relaxed">{toast.message}</p>
            </div>
            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================================
          TOP ENTERPRISE NAVIGATION BAR & ROLE CENTRE SWITCHER
          ====================================================================== */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Organization Identity (Editable by Dev Admin) */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-inner shrink-0">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {isEditingOrg ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={orgInput}
                      onChange={(e) => setOrgInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveOrgName()}
                      className="bg-slate-800 text-white text-sm sm:text-base font-bold px-2.5 py-1 rounded-lg border border-indigo-400 focus:outline-none w-56 sm:w-72"
                      autoFocus
                    />
                    <button
                      onClick={handleSaveOrgName}
                      className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                      title="Save Organization Name"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setOrgInput(db.orgName);
                        setIsEditingOrg(false);
                      }}
                      className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">{db.orgName}</h1>
                    {currentUser.role === 'ADMIN' && (
                      <button
                        onClick={() => {
                          setOrgInput(db.orgName);
                          setIsEditingOrg(true);
                        }}
                        className="p-1 rounded-md text-indigo-300 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Edit Organization Name (Dev Admin)"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <Server className="w-3 h-3" /> REST API Online
                </span>
                <span>•</span>
                <span>{selectedFY} (Jan–Dec)</span>
                <span>•</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    diagnostics.healthy ? 'text-sky-300' : 'text-rose-400'
                  }`}
                >
                  {diagnostics.healthy ? '0 Drift Errors' : `${diagnostics.count} Integrity Alerts`}
                </span>
              </div>
            </div>
          </div>

          {/* Right Action Cluster: FY Selector, Role Centre Button, API Inspector, Notifications */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Financial Year Switcher (Jan-Dec) */}
            <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-indigo-400 mr-1.5 shrink-0" />
              <select
                value={selectedFY}
                onChange={(e) => {
                  const nextFy = e.target.value;
                  setSelectedFY(nextFy);
                  setBookStart(FINANCIAL_YEARS[nextFy].start);
                  setBookEnd(FINANCIAL_YEARS[nextFy].start);
                  setCalendarMonthIndex(nextFy === 'FY2026' ? 11 : 0);
                }}
                aria-label="Financial Year"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                {Object.keys(FINANCIAL_YEARS).map((fy) => (
                  <option key={fy} value={fy} className="bg-slate-900 text-white">
                    {fy} (Jan–Dec)
                  </option>
                ))}
              </select>
              <span className="ml-2 pl-2 border-l border-slate-700 text-[10px] font-mono text-indigo-300">
                Wk {bookingWindowStatus.currentIsoWeek}
              </span>
            </div>

            {/* ROLE CENTRE LAUNCHER / QUICK SWITCHER */}
            <button
              onClick={() => setShowRoleCentreModal(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>Role Centre</span>
              <span className="px-1.5 py-0.5 rounded bg-indigo-800 text-[10px] font-mono">
                {currentUser.role}
              </span>
            </button>

            {/* Full-Stack API & DB Console Toggle */}
            <button
              onClick={() => setShowApiDrawer(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-emerald-300 transition-colors"
              title="Inspect Full-Stack REST API Requests & Database State"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">API Console</span>
              <span className="px-1.5 py-0.2 rounded-full bg-slate-900 text-[10px] text-slate-300">
                {apiLogs.length}
              </span>
            </button>

            {/* Source Blueprint Modal Trigger */}
            <button
              onClick={() => setShowBlueprintModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
              title="View PostgreSQL/Prisma & Express.js Backend Blueprint"
            >
              <Code2 className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">Backend Code</span>
            </button>

            {/* Notifications Bell */}
            <button
              onClick={() => setShowNotifDrawer(true)}
              className="relative p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold flex items-center justify-center text-white">
                  {unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ACTIVE SESSION & RBAC PERMISSIONS STRIP */}
        <div className="bg-slate-950/90 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
              <span className="font-bold text-white">{currentUser.name}</span>
              <span className="text-slate-500">({currentUser.staffId})</span>
              <span className="hidden lg:inline text-slate-600">|</span>
              <span className="hidden lg:inline-flex items-center gap-1 text-slate-400">
                <span>{getDeptName(currentUser.deptId)}</span>
                <ArrowRight className="w-3 h-3 text-slate-600" />
                <span>{getUnitName(currentUser.unitId)}</span>
                <ArrowRight className="w-3 h-3 text-slate-600" />
                <span>{getTeamName(currentUser.teamId)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {currentUser.role === 'ADMIN' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 text-indigo-300 border border-indigo-500/30">
                  <UserCog className="w-3 h-3" /> Dev Admin: Hierarchy, Leadership & Entitlements Provisioning
                </span>
              )}
              {currentUser.role === 'HR' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                  <Eye className="w-3 h-3" /> HR Scope: Org-Wide Utilization, Holidays & Policy Compliance
                </span>
              )}
              {currentUser.role === 'HOD' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                  <Eye className="w-3 h-3" /> Dept Scope: All Units in {getDeptName(currentUser.deptId)}
                </span>
              )}
              {['UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE'].includes(currentUser.role) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/30">
                  <Lock className="w-3 h-3" /> Unit Scope: {getUnitName(currentUser.unitId)} Only (External Units Hidden)
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ======================================================================
          MAIN WORKSPACE CONTAINER
          ====================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* ENTITLEMENT, ROLL-OVER & ACTION CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Entitlement ({selectedFY})</span>
              <Briefcase className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {userBalance.totalEntitled} <span className="text-xs font-normal text-slate-500">days</span>
            </p>
            {userBalance.rolledOverGranted > 0 ? (
              <p className="text-[11px] text-indigo-600 font-semibold mt-1">
                {userBalance.baseEntitled} base + {userBalance.rolledOverGranted} rolled over ({userBalance.priorFy})
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 mt-1">
                Base: {userBalance.baseEntitled} days {selectedFY === 'FY2026' ? '(Initial FY)' : '(0 roll-over)'}
              </p>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Approved Leave</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-emerald-700 mt-2">
              {userBalance.approvedDays} <span className="text-xs font-normal text-slate-500">days</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {userBalance.totalReversedDays > 0
                ? `${userBalance.totalReversedDays} unused/unspent day(s) reversed`
                : 'Active on unit calendar'}
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Approval</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold text-amber-600 mt-2">
              {userBalance.pendingDays} <span className="text-xs font-normal text-slate-500">days</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Awaiting Team Lead / Unit Head</p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Usable Balance</span>
              <Layers className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {userBalance.remaining} <span className="text-xs font-normal text-slate-500">days</span>
            </p>
            {userBalance.rolledOverGranted > 0 && db.rollOverPolicy.enforceExpiryCutoff ? (
              <p className="text-[11px] text-amber-700 font-medium mt-1">
                {userBalance.expiredRollOverDays > 0
                  ? `${userBalance.expiredRollOverDays} roll-over day(s) expired after ${userBalance.cutoffLabel}`
                  : `${userBalance.usableRollOverRemaining} roll-over day(s) expire ${userBalance.cutoffLabel}`}
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 mt-1">Available for {selectedFY}</p>
            )}
          </div>

          <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-xl p-4 shadow-sm text-white flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-medium text-indigo-100">Annual Leave Booking</p>
                {bookingWindowStatus.isFutureFy && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      bookingWindowStatus.isOpen
                        ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                        : 'bg-amber-400/20 text-amber-100 border border-amber-300/30'
                    }`}
                  >
                    {bookingWindowStatus.isOpen
                      ? `Open (Wk ${bookingWindowStatus.openingWeek}+)`
                      : `Opens Wk ${bookingWindowStatus.openingWeek}`}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold mt-0.5">
                {bookingWindowStatus.isOpen ? 'Plan New Time Off' : `${selectedFY} Window Locked`}
              </p>
              {!bookingWindowStatus.isOpen && (
                <p className="text-[11px] text-indigo-100/90 mt-1 leading-snug">
                  Opens ISO Week {bookingWindowStatus.openingWeek} ({bookingWindowStatus.openingDateLabel}). Today: Wk{' '}
                  {bookingWindowStatus.currentIsoWeek}.
                </p>
              )}
            </div>
            <button
              onClick={() => {
                if (!bookingWindowStatus.isOpen) {
                  triggerToast(
                    'WARNING',
                    `Opens in ISO Week ${bookingWindowStatus.openingWeek}`,
                    `Booking for ${selectedFY} unlocks on ${bookingWindowStatus.openingDateLabel} (ISO Week ${bookingWindowStatus.openingWeek}). Current system week is Week ${bookingWindowStatus.currentIsoWeek}.`
                  );
                  return;
                }
                setBookStart(FINANCIAL_YEARS[selectedFY].start);
                setBookEnd(FINANCIAL_YEARS[selectedFY].start);
                setShowBookModal(true);
              }}
              className={`mt-3 w-full inline-flex items-center justify-center gap-2 font-bold text-xs sm:text-sm py-2 px-3 rounded-lg shadow transition-colors ${
                bookingWindowStatus.isOpen
                  ? 'bg-white text-indigo-700 hover:bg-indigo-50'
                  : 'bg-indigo-900/60 text-indigo-200 border border-indigo-400/30 cursor-not-allowed'
              }`}
            >
              {bookingWindowStatus.isOpen ? (
                <>
                  <Plus className="w-4 h-4" /> Book Annual Leave
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" /> Locked Until Wk {bookingWindowStatus.openingWeek}
                </>
              )}
            </button>
          </div>
        </div>

        {/* NEXT-FY BOOKING WINDOW NOTICE BANNER */}
        {bookingWindowStatus.isFutureFy && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
              bookingWindowStatus.isOpen
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {bookingWindowStatus.isOpen ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                {bookingWindowStatus.isOpen ? (
                  <>
                    <strong>{selectedFY} Planning Window Open:</strong> Active since ISO Week{' '}
                    {bookingWindowStatus.openingWeek} ({bookingWindowStatus.openingDateLabel}). Current reference date:{' '}
                    <span className="font-mono">{bookingWindowStatus.refDateIso}</span> (Week{' '}
                    {bookingWindowStatus.currentIsoWeek}).
                  </>
                ) : (
                  <>
                    <strong>{selectedFY} Planning Window Locked:</strong> Next-FY leave booking opens starting{' '}
                    <strong>
                      ISO Week {bookingWindowStatus.openingWeek} ({bookingWindowStatus.openingDateLabel})
                    </strong>
                    . Current reference date: <span className="font-mono">{bookingWindowStatus.refDateIso}</span> (Week{' '}
                    {bookingWindowStatus.currentIsoWeek}).
                  </>
                )}
              </span>
            </div>
            <span className="font-mono text-[11px] opacity-80">
              Policy: Next-FY Opens Week {bookingWindowStatus.openingWeek}
            </span>
          </div>
        )}

        {/* ACTIONABLE POST-LEAVE CONFIRMATION & DISCREPANCY REVIEW BANNER */}
        {(myDueLeaveConfirmations.length > 0 || managerDueLeaveConfirmations.length > 0) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-950">
                <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                <h3 className="text-xs sm:text-sm font-bold">
                  Post-Leave Attendance & Days Confirmation Required (
                  {myDueLeaveConfirmations.length + managerDueLeaveConfirmations.length})
                </h3>
              </div>
              <span className="text-[11px] font-mono text-amber-800">
                Ref Date: {activeReferenceIso}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myDueLeaveConfirmations.map((lv) => {
                const isDiscrepancy = lv.utilizationStatus === 'DISCREPANCY_FLAGGED';
                return (
                  <div
                    key={`emp-due-${lv.id}`}
                    className={`rounded-xl border p-3.5 bg-white flex flex-col justify-between gap-2.5 ${
                      isDiscrepancy ? 'border-rose-400 ring-1 ring-rose-200' : 'border-amber-200'
                    }`}
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          Your Leave: {lv.startDate} → {lv.endDate} ({lv.days}d)
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isDiscrepancy
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isDiscrepancy ? 'Discrepancy — Review & Update' : 'Employee Confirmation Due'}
                        </span>
                      </div>
                      {isDiscrepancy ? (
                        <p className="text-rose-700">
                          You confirmed <strong>{lv.employeeConfirm?.confirmedDays}d</strong>, while Team Lead/Unit Head confirmed{' '}
                          <strong>{lv.managerConfirm?.confirmedDays}d</strong>. Please reconcile.
                        </p>
                      ) : (
                        <p className="text-slate-600">
                          Confirm whether you proceeded on leave as planned and actual business days absent.
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => openUtilizationModal(lv, 'EMPLOYEE')}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold text-white transition-colors ${
                        isDiscrepancy
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {isDiscrepancy ? 'Review & Update Employee Confirmation' : 'Confirm My Leave Utilization'}
                    </button>
                  </div>
                );
              })}

              {managerDueLeaveConfirmations.map((lv) => {
                const emp = db.employees.find((e) => e.id === lv.employeeId);
                const isDiscrepancy = lv.utilizationStatus === 'DISCREPANCY_FLAGGED';
                return (
                  <div
                    key={`mgr-due-${lv.id}`}
                    className={`rounded-xl border p-3.5 bg-white flex flex-col justify-between gap-2.5 ${
                      isDiscrepancy ? 'border-rose-400 ring-1 ring-rose-200' : 'border-sky-200'
                    }`}
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {emp?.name}: {lv.startDate} → {lv.endDate} ({lv.days}d)
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isDiscrepancy
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {isDiscrepancy ? 'Discrepancy — Review & Update' : 'Expired — Manager Check Due'}
                        </span>
                      </div>
                      {isDiscrepancy ? (
                        <p className="text-rose-700">
                          Employee confirmed <strong>{lv.employeeConfirm?.confirmedDays}d</strong> vs Manager{' '}
                          <strong>{lv.managerConfirm?.confirmedDays}d</strong>. Review & update to resolve.
                        </p>
                      ) : (
                        <p className="text-slate-600">
                          Leave period has expired. Confirm staff absence from work and actual days spent.
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => openUtilizationModal(lv, 'MANAGER')}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold text-white transition-colors ${
                        isDiscrepancy
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-slate-900 hover:bg-slate-800'
                      }`}
                    >
                      {isDiscrepancy ? 'Review & Update Manager Confirmation' : 'Confirm Staff Leave Utilization'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* NAVIGATION TABS (STRICTLY TAILORED TO ROLE SEPARATION) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab('calendar')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'calendar'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <CalendarIcon className="w-4 h-4" /> Scoped Leave Calendar
            </button>

            <button
              onClick={() => setActiveTab('my-leaves')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'my-leaves'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <FileText className="w-4 h-4" /> My Leave Plans
            </button>

            {['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'].includes(currentUser.role) && (
              <button
                onClick={() => setActiveTab('approvals')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'approvals'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <ShieldCheck className="w-4 h-4" /> Approvals & Post-Leave Checks
                {pendingApprovalsCount + managerDueLeaveConfirmations.length > 0 && (
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500 text-slate-950">
                    {pendingApprovalsCount + managerDueLeaveConfirmations.length}
                  </span>
                )}
              </button>
            )}

            {/* DEV ADMIN EXCLUSIVE CONSOLE */}
            {currentUser.role === 'ADMIN' && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <UserCog className="w-4 h-4 text-indigo-500" /> Dev Admin: Hierarchy & Roles
              </button>
            )}

            {/* HR OPERATIONS EXCLUSIVE CONSOLE */}
            {currentUser.role === 'HR' && (
              <button
                onClick={() => setActiveTab('hr-ops')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'hr-ops'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-indigo-500" /> HR Operations: Holidays & Utilization
              </button>
            )}

            <button
              onClick={() => setActiveTab('audit')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'audit'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <History className="w-4 h-4" /> Audit Log
            </button>
          </div>

          <button
            onClick={() => setShowRoleCentreModal(true)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
          >
            <Crown className="w-3.5 h-3.5" /> Switch Role in Role Centre
          </button>
        </div>

        {/* ====================================================================
            TAB CONTENT ROUTER
            ==================================================================== */}
        {activeTab === 'calendar' && (
          <CalendarView
            selectedFY={selectedFY}
            monthIndex={calendarMonthIndex}
            setMonthIndex={setCalendarMonthIndex}
            visibleEmployees={visibleEmployees}
            visibleLeaves={visibleLeaves}
            departments={db.departments}
            units={db.units}
            teams={db.teams}
            holidays={db.holidays.filter((h) => h.fy === selectedFY)}
            currentUser={currentUser}
            showPending={showPendingOnCalendar}
            setShowPending={setShowPendingOnCalendar}
            filterDeptId={filterDeptId}
            setFilterDeptId={setFilterDeptId}
            filterUnitId={filterUnitId}
            setFilterUnitId={setFilterUnitId}
          />
        )}

        {activeTab === 'my-leaves' && (
          <MyLeavesView
            leaves={db.leaves.filter((l) => l.employeeId === currentUser.id && l.fy === selectedFY)}
            selectedFY={selectedFY}
            activeReferenceIso={activeReferenceIso}
            bookingWindowStatus={bookingWindowStatus}
            onOpenBook={() => {
              if (!bookingWindowStatus.isOpen) {
                triggerToast(
                  'WARNING',
                  `Opens in ISO Week ${bookingWindowStatus.openingWeek}`,
                  `Booking for ${selectedFY} unlocks on ${bookingWindowStatus.openingDateLabel}.`
                );
                return;
              }
              setShowBookModal(true);
            }}
            onWithdraw={handleWithdrawPendingLeave}
            onConfirmUtilization={(lv) => openUtilizationModal(lv, 'EMPLOYEE')}
          />
        )}

        {activeTab === 'approvals' && ['HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD'].includes(currentUser.role) && (
          <ApprovalsView
            approvals={actionableApprovals}
            employees={db.employees}
            activeReferenceIso={activeReferenceIso}
            getDeptName={getDeptName}
            getUnitName={getUnitName}
            getTeamName={getTeamName}
            onApprove={handleApproveLeave}
            onInitiateDecline={(lv) => {
              setDeclineTargetLeave(lv);
              setDeclineReason('');
            }}
            onConfirmUtilization={(lv) => openUtilizationModal(lv, 'MANAGER')}
          />
        )}

        {activeTab === 'admin' && currentUser.role === 'ADMIN' && (
          <DevAdminConsole
            db={db}
            setDb={setDb}
            selectedFY={selectedFY}
            currentUser={currentUser}
            apiClient={apiClient}
            triggerToast={triggerToast}
            onEditOrgClick={() => {
              setOrgInput(db.orgName);
              setIsEditingOrg(true);
            }}
          />
        )}

        {activeTab === 'hr-ops' && currentUser.role === 'HR' && (
          <HrOperationsConsole
            db={db}
            setDb={setDb}
            selectedFY={selectedFY}
            currentUser={currentUser}
            apiClient={apiClient}
            triggerToast={triggerToast}
          />
        )}

        {activeTab === 'audit' && <AuditTrailView auditLogs={db.auditLogs} />}
      </main>

      {/* ======================================================================
          MODAL 1: ROLE CENTRE & RBAC PERMISSIONS MATRIX
          ====================================================================== */}
      {showRoleCentreModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="text-base font-bold">Enterprise Role Centre & Access Control Matrix</h2>
                  <p className="text-xs text-slate-300">
                    Select any role persona below to test strict RBAC boundaries, approvals, and calendar isolation
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowRoleCentreModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(ROLE_DEFINITIONS).map((roleDef) => {
                const usersInRole = db.employees.filter((e) => e.role === roleDef.code);
                const isCurrentRole = currentUser.role === roleDef.code;
                return (
                  <div
                    key={roleDef.code}
                    className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${
                      isCurrentRole
                        ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${roleDef.badgeClass}`}>
                          {roleDef.label} ({roleDef.code})
                        </span>
                        {isCurrentRole && (
                          <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                            Active Role
                          </span>
                        )}
                      </div>

                      <ul className="space-y-1 text-xs text-slate-600 pl-4 list-disc">
                        {roleDef.permissions.map((perm, idx) => (
                          <li key={idx}>{perm}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Switch Session As:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {usersInRole.map((u) => (
                          <button
                            key={u.id}
                            onClick={() => {
                              setCurrentUserId(u.id);
                              setShowRoleCentreModal(false);
                              triggerToast(
                                'INFO',
                                `Authenticated as ${u.name}`,
                                `Active Role: ${roleDef.label} (${getUnitName(u.unitId)})`
                              );
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              u.id === currentUserId
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 hover:bg-indigo-600 hover:text-white text-slate-800 border-slate-200'
                            }`}
                          >
                            {u.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 2: BOOK ANNUAL LEAVE (WITH HOLIDAY & TEAM/UNIT OVERLAP CHECK)
          ====================================================================== */}
      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Plan Annual Leave ({selectedFY})</h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {currentUser.name} • {getUnitName(currentUser.unitId)} ({getTeamName(currentUser.teamId)})
                </p>
              </div>
              <button
                onClick={() => setShowBookModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitLeave} className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-slate-500">Valid Balance for Selected Dates:</span>{' '}
                    <strong className="text-slate-900 text-sm">
                      {bookingPreview.allowedForRequestedRange} days
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Net Business Days:</span>{' '}
                    <strong
                      className={`text-sm ${
                        bookingPreview.days > bookingPreview.allowedForRequestedRange
                          ? 'text-rose-600'
                          : 'text-indigo-600'
                      }`}
                    >
                      {bookingPreview.days} days
                    </strong>
                  </div>
                </div>

                {bookingPreview.balanceAtBookingDate.rolledOverGranted > 0 && (
                  <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[11px]">
                    <span className="text-indigo-700 font-medium">
                      Includes {bookingPreview.balanceAtBookingDate.rolledOverGranted} rolled-over day(s) from{' '}
                      {bookingPreview.balanceAtBookingDate.priorFy}
                    </span>
                    {db.rollOverPolicy.enforceExpiryCutoff && (
                      <span
                        className={`font-bold ${
                          bookingPreview.balanceAtBookingDate.isPastCutoff
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {bookingPreview.balanceAtBookingDate.isPastCutoff
                          ? `Expired after ${bookingPreview.balanceAtBookingDate.cutoffLabel}`
                          : `Must use by ${bookingPreview.balanceAtBookingDate.cutoffLabel}`}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    min={FINANCIAL_YEARS[selectedFY].start}
                    max={FINANCIAL_YEARS[selectedFY].end}
                    value={bookStart}
                    onChange={(e) => {
                      setBookStart(e.target.value);
                      if (e.target.value > bookEnd) setBookEnd(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    min={bookStart || FINANCIAL_YEARS[selectedFY].start}
                    max={FINANCIAL_YEARS[selectedFY].end}
                    value={bookEnd}
                    onChange={(e) => setBookEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Weekends and HR-configured public holidays in {selectedFY} are automatically excluded.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Handover & Leave Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional handover details for your Team Lead / Unit Head..."
                  value={bookReason}
                  onChange={(e) => setBookReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* LIVE TEAM / UNIT OVERLAP NOTIFICATION */}
              {bookingPreview.overlaps.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-900">
                      <p className="font-bold">Team / Unit Overlap Notification</p>
                      <p className="mt-0.5 leading-relaxed">
                        Colleagues in <strong>{getUnitName(currentUser.unitId)}</strong> already have approved or
                        pending leave on overlapping dates. You can still submit, and it will be{' '}
                        <strong>flagged for Team Lead / Unit Head override</strong>:
                      </p>
                    </div>
                  </div>
                  <ul className="pl-7 space-y-1 text-xs text-amber-950 list-disc">
                    {bookingPreview.overlaps.map((ov) => (
                      <li key={ov.leaveId}>
                        <span className="font-semibold">{ov.peerName}</span> ({ov.teamName}) — {ov.startDate} to{' '}
                        {ov.endDate}{' '}
                        <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200/80">
                          {ov.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {bookingPreview.days > bookingPreview.allowedForRequestedRange && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Exceeds valid {selectedFY} balance ({bookingPreview.allowedForRequestedRange} days available for
                    these dates).
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    bookingPreview.outOfFyBounds ||
                    bookingPreview.blockedByDecemberRule ||
                    bookingPreview.days <= 0 ||
                    bookingPreview.days > bookingPreview.allowedForRequestedRange
                  }
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-colors"
                >
                  {bookingPreview.overlaps.length > 0 ? 'Submit with Overlap Flag' : 'Submit Leave Booking'}
                </button>
              </div>
              {bookingPreview.blockedByDecemberRule && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    <strong>December Restriction Active:</strong> Dev Admin has disabled leave bookings in December. Select dates outside December.
                  </span>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 3: DECLINE LEAVE WITH MANDATORY REASON
          ====================================================================== */}
      {declineTargetLeave && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-rose-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-300" />
                <h2 className="text-base font-bold">Decline Leave Request</h2>
              </div>
              <button
                onClick={() => setDeclineTargetLeave(null)}
                className="p-1 rounded-lg text-rose-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmDecline} className="p-6 space-y-4">
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <p>
                  <strong>Employee:</strong>{' '}
                  {db.employees.find((e) => e.id === declineTargetLeave.employeeId)?.name}
                </p>
                <p>
                  <strong>Dates:</strong> {declineTargetLeave.startDate} to {declineTargetLeave.endDate} (
                  {declineTargetLeave.days} days)
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Rejection Reason <span className="text-rose-600">* (Required for Employee & Audit)</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Provide clear operational reason for declining this annual leave booking..."
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeclineTargetLeave(null)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm"
                >
                  Confirm Decline & Notify
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 3B: POST-LEAVE UTILIZATION & DAYS ABSENT CONFIRMATION
          ====================================================================== */}
      {confirmModalState && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div
              className={`px-6 py-4 text-white flex items-center justify-between ${
                confirmModalState.leave.utilizationStatus === 'DISCREPANCY_FLAGGED'
                  ? 'bg-rose-900'
                  : 'bg-slate-900'
              }`}
            >
              <div>
                <h2 className="text-base font-bold">
                  {confirmModalState.party === 'EMPLOYEE'
                    ? 'Employee Leave Utilization Confirmation'
                    : 'Team Lead / Unit Head Utilization Confirmation'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {db.employees.find((e) => e.id === confirmModalState.leave.employeeId)?.name} •{' '}
                  {confirmModalState.leave.startDate} to {confirmModalState.leave.endDate} (
                  {confirmModalState.leave.days} booked days)
                </p>
              </div>
              <button
                onClick={() => setConfirmModalState(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUtilizationConfirmation} className="p-6 space-y-4">
              {/* Show counterpart submission or discrepancy status if present */}
              {(confirmModalState.leave.employeeConfirm || confirmModalState.leave.managerConfirm) && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-800">Recorded Confirmation Status:</p>
                  <p className="text-slate-600">
                    • Employee:{' '}
                    {confirmModalState.leave.employeeConfirm
                      ? `${
                          confirmModalState.leave.employeeConfirm.proceeded
                            ? `Used (${confirmModalState.leave.employeeConfirm.confirmedDays} days)`
                            : 'Did NOT proceed (0 days)'
                        }`
                      : 'Pending employee response'}
                  </p>
                  <p className="text-slate-600">
                    • Team Lead / Unit Head:{' '}
                    {confirmModalState.leave.managerConfirm
                      ? `${
                          confirmModalState.leave.managerConfirm.proceeded
                            ? `Confirmed absent (${confirmModalState.leave.managerConfirm.confirmedDays} days)`
                            : 'Confirmed NOT absent (0 days)'
                        }`
                      : 'Pending Team Lead / Unit Head response'}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  {confirmModalState.party === 'EMPLOYEE'
                    ? 'Did you proceed on annual leave / remain absent from work as planned?'
                    : 'Was the employee absent from work on annual leave as planned?'}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmProceeded(true);
                      if (confirmDaysInput === 0) setConfirmDaysInput(confirmModalState.leave.days);
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                      confirmProceeded
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Yes — Leave Used
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmProceeded(false);
                      setConfirmDaysInput(0);
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                      !confirmProceeded
                        ? 'bg-amber-50 border-amber-500 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    No — Did Not Proceed (0d)
                  </button>
                </div>
              </div>

              {confirmProceeded && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Confirmed Number of Business Days Absent (Max {confirmModalState.leave.days})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={confirmModalState.leave.days}
                    required
                    value={confirmDaysInput}
                    onChange={(e) => setConfirmDaysInput(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                  {Number(confirmDaysInput) < confirmModalState.leave.days && (
                    <p className="text-[11px] text-indigo-700 font-semibold mt-1">
                      Note: Unspent {confirmModalState.leave.days - Number(confirmDaysInput)} day(s) will be
                      reversed back to outstanding balance once both confirmations match.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmation Remarks / Recall Details
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional notes (e.g., recalled early due to release, or deferred leave)..."
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmModalState(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                >
                  Submit Utilization Confirmation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================================
          DRAWER: FULL-STACK REST API & DATABASE INSPECTOR
          ====================================================================== */}
      {showApiDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-slate-950 text-slate-100 w-full max-w-2xl h-full shadow-2xl flex flex-col border-l border-slate-800">
            <div className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm">Full-Stack REST API & Persistence Console</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetDemoDatabase}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-800 text-xs font-semibold"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Demo DB
                </button>
                <button
                  onClick={() => setShowApiDrawer(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-900/60 border-b border-slate-800 grid grid-cols-4 gap-2 text-center text-xs">
              <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                <p className="text-slate-400 text-[10px]">Departments</p>
                <p className="font-bold text-white text-sm">{db.departments.length}</p>
              </div>
              <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                <p className="text-slate-400 text-[10px]">Units</p>
                <p className="font-bold text-white text-sm">{db.units.length}</p>
              </div>
              <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                <p className="text-slate-400 text-[10px]">Teams</p>
                <p className="font-bold text-white text-sm">{db.teams.length}</p>
              </div>
              <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                <p className="text-slate-400 text-[10px]">Employees</p>
                <p className="font-bold text-white text-sm">{db.employees.length}</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
              {apiLogs.map((log) => (
                <div key={log.id} className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          log.method === 'GET'
                            ? 'bg-sky-900 text-sky-300'
                            : log.method === 'POST'
                            ? 'bg-emerald-900 text-emerald-300'
                            : 'bg-amber-900 text-amber-300'
                        }`}
                      >
                        {log.method}
                      </span>
                      <span className="text-white font-semibold">{log.endpoint}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className={log.status >= 400 ? 'text-rose-400' : 'text-emerald-400'}>
                        {log.status}
                      </span>
                      <span className="text-slate-500">{log.latencyMs}ms</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Role: <span className="text-indigo-300">{log.role}</span> • {log.timestamp}
                  </div>
                  {log.requestBody && (
                    <pre className="bg-slate-950 p-2 rounded text-[11px] text-amber-200 overflow-x-auto">
                      Payload: {JSON.stringify(log.requestBody)}
                    </pre>
                  )}
                  <div className="text-[11px] text-emerald-300">→ {log.responseSummary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================
          MODAL 4: PRODUCTION BACKEND SOURCE BLUEPRINT (PRISMA + EXPRESS RBAC)
          ====================================================================== */}
      {showBlueprintModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-950 text-slate-100 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-800 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-sky-400" />
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Production Full-Stack Backend Blueprint (PostgreSQL / Prisma + Express RBAC)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Deployable schema & server middleware matching this application's API contract
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(FULLSTACK_BLUEPRINT_CODE);
                    triggerToast('SUCCESS', 'Copied to Clipboard', 'Full-stack backend source blueprint copied.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </button>
                <button
                  onClick={() => setShowBlueprintModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <pre className="p-5 overflow-auto text-xs font-mono text-slate-200 leading-relaxed flex-1">
              {FULLSTACK_BLUEPRINT_CODE}
            </pre>
          </div>
        </div>
      )}

      {/* ======================================================================
          DRAWER: NOTIFICATIONS CENTER
          ====================================================================== */}
      {showNotifDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-sm">Notifications ({currentUser.name})</h3>
              </div>
              <div className="flex items-center gap-2">
                {unreadNotifCount > 0 && (
                  <button
                    onClick={markAllNotifsRead}
                    className="text-xs text-indigo-300 hover:text-white underline"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  onClick={() => setShowNotifDrawer(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {userNotifications.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No notifications for {currentUser.name}.
                </div>
              ) : (
                userNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                      n.type === 'WARNING'
                        ? 'bg-amber-50/70 border-amber-200'
                        : n.type === 'ERROR'
                        ? 'bg-rose-50/70 border-rose-200'
                        : n.type === 'SUCCESS'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{n.title}</span>
                      <span className="text-[10px] text-slate-400">{n.time}</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SUB-VIEW 1: SCOPED LEAVE CALENDAR MATRIX
// ============================================================================
function CalendarView({
  selectedFY,
  monthIndex,
  setMonthIndex,
  visibleEmployees,
  visibleLeaves,
  departments,
  units,
  teams,
  holidays,
  currentUser,
  showPending,
  setShowPending,
  filterDeptId,
  setFilterDeptId,
  filterUnitId,
  setFilterUnitId,
}) {
  const fyMonths = FINANCIAL_YEARS[selectedFY].months;
  const activeMonthObj = fyMonths[monthIndex] || fyMonths[0];
  const { year, month } = activeMonthObj;

  const monthLabel = new Date(year, month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const holidayMap = useMemo(() => {
    const map = new Map();
    holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [holidays]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const dateObj = new Date(year, month, d);
    const dow = dateObj.getDay();
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return {
      day: d,
      iso,
      isWeekend: dow === 0 || dow === 6,
      holidayName: holidayMap.get(iso) || null,
      weekdayShort: dateObj.toLocaleString('en-US', { weekday: 'narrow' }),
    };
  });

  const filteredEmployees = useMemo(() => {
    return visibleEmployees.filter((emp) => {
      if (filterDeptId !== 'ALL' && emp.deptId !== filterDeptId) return false;
      if (filterUnitId !== 'ALL' && emp.unitId !== filterUnitId) return false;
      return true;
    });
  }, [visibleEmployees, filterDeptId, filterUnitId]);

  const availableUnits = useMemo(() => {
    const unitIds = new Set(visibleEmployees.map((e) => e.unitId));
    return units.filter((u) => unitIds.has(u.id) && (filterDeptId === 'ALL' || u.deptId === filterDeptId));
  }, [visibleEmployees, units, filterDeptId]);

  const availableDepts = useMemo(() => {
    const deptIds = new Set(visibleEmployees.map((e) => e.deptId));
    return departments.filter((d) => deptIds.has(d.id));
  }, [visibleEmployees, departments]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMonthIndex((prev) => Math.max(0, prev - 1))}
            disabled={monthIndex === 0}
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-[165px] text-center">
            <h2 className="text-base font-bold text-slate-900">{monthLabel}</h2>
            <p className="text-[11px] text-slate-500">
              Month {monthIndex + 1} of 12 ({selectedFY})
            </p>
          </div>
          <button
            onClick={() => setMonthIndex((prev) => Math.min(fyMonths.length - 1, prev + 1))}
            disabled={monthIndex === fyMonths.length - 1}
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {['ADMIN', 'HR'].includes(currentUser.role) && availableDepts.length > 1 && (
            <select
              value={filterDeptId}
              onChange={(e) => {
                setFilterDeptId(e.target.value);
                setFilterUnitId('ALL');
              }}
              className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700"
            >
              <option value="ALL">All Departments</option>
              {availableDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {['ADMIN', 'HR', 'HOD'].includes(currentUser.role) && availableUnits.length > 1 && (
            <select
              value={filterUnitId}
              onChange={(e) => setFilterUnitId(e.target.value)}
              className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700"
            >
              <option value="ALL">All Visible Units</option>
              {availableUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showPending}
              onChange={(e) => setShowPending(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500"
            />
            Show Pending Requests
          </label>
        </div>
      </div>

      {/* Legend & Visibility Isolation Banner */}
      <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" /> Approved Leave
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-3 h-3 rounded-xs bg-amber-400 border border-amber-600 inline-block" /> Pending Review
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-3 h-3 rounded-xs bg-rose-500 inline-block" /> Overlap Flagged
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-3 h-3 rounded-xs bg-indigo-200 inline-block" /> Public Holiday
          </span>
        </div>

        <div className="text-slate-500 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-400" />
          <span>
            Showing <strong>{filteredEmployees.length}</strong> staff within authorized scope
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80">
              <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 min-w-[245px] border-r border-slate-200">
                Employee / Unit & Team
              </th>
              {monthDays.map((md) => (
                <th
                  key={md.iso}
                  title={md.holidayName || md.iso}
                  className={`px-1 py-2 text-center min-w-[30px] border-r border-slate-100 ${
                    md.holidayName
                      ? 'bg-indigo-100 text-indigo-800'
                      : md.isWeekend
                      ? 'bg-slate-100/90 text-slate-400'
                      : 'text-slate-600'
                  }`}
                >
                  <div className="text-[10px] font-medium">{md.weekdayShort}</div>
                  <div className="text-xs font-bold">{md.day}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {filteredEmployees.map((emp) => {
              const empLeaves = visibleLeaves.filter(
                (lv) =>
                  lv.employeeId === emp.id &&
                  lv.status !== 'DECLINED' &&
                  (showPending || lv.status === 'APPROVED')
              );
              const unitObj = units.find((u) => u.id === emp.unitId);
              const teamObj = teams.find((t) => t.id === emp.teamId);

              return (
                <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-slate-200">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-7 h-7 rounded-full ${emp.avatarColor} text-white font-bold text-[11px] flex items-center justify-center shrink-0`}
                      >
                        {emp.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {emp.name}{' '}
                          {emp.id === currentUser.id && <span className="text-indigo-600">(You)</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {unitObj?.name.replace(' Unit', '')} • {teamObj?.name.replace(' Team', '')}
                        </p>
                      </div>
                    </div>
                  </td>

                  {monthDays.map((md) => {
                    if (md.holidayName) {
                      return (
                        <td
                          key={md.iso}
                          className="bg-indigo-50/90 border-r border-slate-100 text-center text-[10px] font-bold text-indigo-500"
                          title={`Public Holiday: ${md.holidayName}`}
                        >
                          H
                        </td>
                      );
                    }
                    if (md.isWeekend) {
                      return (
                        <td
                          key={md.iso}
                          className="bg-slate-100/80 border-r border-slate-100"
                          title={`${md.iso} (Weekend)`}
                        />
                      );
                    }

                    const matchingLeave = empLeaves.find(
                      (lv) => md.iso >= lv.startDate && md.iso <= lv.endDate
                    );
                    if (!matchingLeave) {
                      return <td key={md.iso} className="border-r border-slate-100" />;
                    }

                    const isApproved = matchingLeave.status === 'APPROVED';
                    const isConflict = matchingLeave.hasConflict;

                    let cellClasses = 'bg-emerald-500 text-white';
                    if (!isApproved && isConflict) {
                      cellClasses = 'bg-rose-500 text-white';
                    } else if (!isApproved) {
                      cellClasses = 'bg-amber-400 text-slate-950';
                    } else if (isApproved && isConflict) {
                      cellClasses = 'bg-emerald-600 ring-1 ring-inset ring-amber-300 text-white';
                    }

                    return (
                      <td
                        key={md.iso}
                        className={`border-r border-slate-100 p-0.5 text-center font-bold ${cellClasses}`}
                        title={`${emp.name}: ${matchingLeave.startDate} to ${matchingLeave.endDate} (${matchingLeave.status}${
                          isConflict ? ' - Overlap Flagged' : ''
                        })`}
                      >
                        {isConflict ? '!' : isApproved ? '✓' : '•'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// SUB-VIEW 2: MY LEAVE PLANS
// ============================================================================
function MyLeavesView({
  leaves,
  selectedFY,
  activeReferenceIso,
  bookingWindowStatus,
  onOpenBook,
  onWithdraw,
  onConfirmUtilization,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">My Annual Leave Bookings ({selectedFY})</h2>
          <p className="text-xs text-slate-500">
            Approval status, post-leave utilization confirmation, reversals, and manager feedback
          </p>
        </div>
        <button
          onClick={onOpenBook}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
            bookingWindowStatus?.isOpen !== false
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
          }`}
        >
          {bookingWindowStatus?.isOpen !== false ? (
            <>
              <Plus className="w-4 h-4" /> Plan Leave
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" /> Opens Wk {bookingWindowStatus?.openingWeek}
            </>
          )}
        </button>
      </div>

      {leaves.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No annual leave bookings found for {selectedFY}.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {leaves.map((lv) => {
            const canEmployeeConfirm =
              lv.status === 'APPROVED' &&
              !['RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED'].includes(lv.utilizationStatus) &&
              (activeReferenceIso >= lv.startDate || lv.utilizationStatus === 'DISCREPANCY_FLAGGED');

            return (
              <div key={lv.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {lv.startDate} → {lv.endDate}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                      {lv.days} booked days
                    </span>
                    <StatusBadge
                      status={lv.status}
                      hasConflict={lv.hasConflict}
                      overrideApproved={lv.overrideApproved}
                      utilizationStatus={lv.utilizationStatus}
                      reversedDays={lv.reversedDays}
                    />
                  </div>
                  <p className="text-xs text-slate-600">{lv.reason}</p>

                  {lv.utilizationStatus === 'DISCREPANCY_FLAGGED' && (
                    <div className="text-xs text-rose-900 bg-rose-50 border border-rose-300 rounded-lg px-3 py-2">
                      <strong>Discrepancy Flagged:</strong> You confirmed{' '}
                      <strong>{lv.employeeConfirm?.confirmedDays}d</strong>, while Team Lead/Unit Head confirmed{' '}
                      <strong>{lv.managerConfirm?.confirmedDays}d</strong>. Please review and update.
                    </div>
                  )}

                  {lv.reversedDays > 0 && (
                    <div className="text-xs text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5">
                      <strong>Balance Reversal Applied:</strong> {lv.reversedDays} unused/unspent day(s) returned to
                      your outstanding {selectedFY} balance ({lv.finalConfirmedDays} day(s) utilized).
                    </div>
                  )}

                  {lv.hasConflict && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 inline-block">
                      <strong>Overlap Flag:</strong> {lv.conflictDetails.join('; ')}
                    </p>
                  )}

                  {lv.status === 'DECLINED' && lv.decisionReason && (
                    <div className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                      <strong>Declined by {lv.decisionBy}:</strong> "{lv.decisionReason}"
                    </div>
                  )}
                </div>

                <div className="text-xs text-slate-400 shrink-0 sm:text-right flex flex-col sm:items-end gap-2">
                  <div>
                    <p>Submitted: {lv.submittedAt}</p>
                    {lv.decidedAt && (
                      <p className="text-slate-500 mt-0.5">
                        {lv.status === 'APPROVED' ? 'Approved' : 'Declined'} by {lv.decisionBy} ({lv.decidedAt})
                      </p>
                    )}
                  </div>
                  {canEmployeeConfirm && onConfirmUtilization && (
                    <button
                      onClick={() => onConfirmUtilization(lv)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-xs transition-colors ${
                        lv.utilizationStatus === 'DISCREPANCY_FLAGGED'
                          ? 'bg-rose-600 hover:bg-rose-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {lv.utilizationStatus === 'DISCREPANCY_FLAGGED'
                        ? 'Review & Update Days'
                        : lv.employeeConfirm
                        ? 'Update Confirmation'
                        : 'Confirm Leave Used'}
                    </button>
                  )}
                  {lv.status === 'PENDING' && onWithdraw && (
                    <button
                      onClick={() => onWithdraw(lv)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-[11px] font-semibold transition-colors"
                    >
                      Withdraw Request
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SUB-VIEW 3: APPROVALS & CONFLICT OVERRIDE WORKFLOW
// ============================================================================
function ApprovalsView({
  approvals,
  employees,
  activeReferenceIso,
  getDeptName,
  getUnitName,
  getTeamName,
  onApprove,
  onInitiateDecline,
  onConfirmUtilization,
}) {
  const [filterStatus, setFilterStatus] = useState('ALL');
  const filtered = approvals.filter((lv) => filterStatus === 'ALL' || lv.status === filterStatus);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Leave Approvals, Conflict Overrides & Post-Leave Confirmations
          </h2>
          <p className="text-xs text-slate-500">
            Approve or decline bookings in your jurisdiction and confirm staff absence days at leave expiration
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
          {['ALL', 'PENDING', 'APPROVED', 'DECLINED'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                filterStatus === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">No leave requests match this filter.</div>
      ) : (
        <div className="divide-y divide-slate-200">
          {filtered.map((lv) => {
            const emp = employees.find((e) => e.id === lv.employeeId);
            const canManagerConfirm =
              lv.status === 'APPROVED' &&
              !['RECONCILED', 'REVERSED_UNUSED', 'PARTIAL_REVERSED'].includes(lv.utilizationStatus) &&
              (activeReferenceIso >= lv.endDate || lv.utilizationStatus === 'DISCREPANCY_FLAGGED');

            return (
              <div
                key={lv.id}
                className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  lv.utilizationStatus === 'DISCREPANCY_FLAGGED'
                    ? 'bg-rose-50/50'
                    : lv.hasConflict && lv.status === 'PENDING'
                    ? 'bg-amber-50/50'
                    : ''
                }`}
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{emp?.name}</span>
                    <span className="text-xs text-slate-500">
                      ({getDeptName(emp?.deptId)} → {getUnitName(emp?.unitId)} → {getTeamName(emp?.teamId)})
                    </span>
                    <StatusBadge
                      status={lv.status}
                      hasConflict={lv.hasConflict}
                      overrideApproved={lv.overrideApproved}
                      utilizationStatus={lv.utilizationStatus}
                      reversedDays={lv.reversedDays}
                    />
                  </div>

                  <div className="text-xs text-slate-700 flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-indigo-700">
                      {lv.startDate} to {lv.endDate} ({lv.days} days)
                    </span>
                    <span className="text-slate-400">•</span>
                    <span>Note: "{lv.reason}"</span>
                  </div>

                  {lv.utilizationStatus === 'DISCREPANCY_FLAGGED' && (
                    <div className="rounded-xl bg-rose-100/80 border border-rose-300 p-3 text-xs text-rose-950 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Confirmation Discrepancy Flagged</p>
                        <p className="mt-0.5">
                          Employee confirmed <strong>{lv.employeeConfirm?.confirmedDays} day(s)</strong>, whereas
                          Manager confirmed <strong>{lv.managerConfirm?.confirmedDays} day(s)</strong>. Both parties
                          must review and update.
                        </p>
                      </div>
                    </div>
                  )}

                  {lv.hasConflict && (
                    <div className="rounded-xl bg-amber-100/80 border border-amber-300 p-3 text-xs text-amber-950 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Team / Unit Overlap Flagged</p>
                        <p className="mt-0.5">{lv.conflictDetails.join(' | ')}</p>
                      </div>
                    </div>
                  )}

                  {lv.status === 'DECLINED' && lv.decisionReason && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                      <strong>Rejection Reason:</strong> {lv.decisionReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {lv.status === 'PENDING' ? (
                    <>
                      <button
                        onClick={() => onApprove(lv)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors ${
                          lv.hasConflict
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        {lv.hasConflict ? 'Override & Approve' : 'Approve'}
                      </button>
                      <button
                        onClick={() => onInitiateDecline(lv)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 transition-colors"
                      >
                        <X className="w-4 h-4" /> Decline
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col sm:items-end gap-1.5">
                      <span className="text-xs text-slate-400">
                        Processed by {lv.decisionBy} ({lv.decidedAt})
                      </span>
                      {canManagerConfirm && onConfirmUtilization && (
                        <button
                          onClick={() => onConfirmUtilization(lv)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-xs transition-colors ${
                            lv.utilizationStatus === 'DISCREPANCY_FLAGGED'
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-slate-900 hover:bg-slate-800'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          {lv.utilizationStatus === 'DISCREPANCY_FLAGGED'
                            ? 'Review & Update Days'
                            : lv.managerConfirm
                            ? 'Update Confirmation'
                            : 'Confirm Days Absent'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SUB-VIEW 4: DEV ADMIN CONSOLE (STRICTLY SEPARATED FROM HR)
// - Edit Organization Name
// - Configure Optional Leave Roll-Over Policy + Admin Expiry Cutoff Date
// - Create Employee Profile & Set Dept => Unit => Team
// - Set Entitled Days per Employee
// - Set Dept Head (HoD), Set Unit Head, Set Team Lead
// - Create Departments, Units & Teams
// ============================================================================
function DevAdminConsole({ db, setDb, selectedFY, currentUser, apiClient, triggerToast, onEditOrgClick }) {
  // 0. Roll-Over Policy Local Form State
  const [roEnabled, setRoEnabled] = useState(db.rollOverPolicy.enabled);
  const [roMaxDays, setRoMaxDays] = useState(db.rollOverPolicy.maxCarryOverDays);
  const [roEnforceCutoff, setRoEnforceCutoff] = useState(db.rollOverPolicy.enforceExpiryCutoff);
  const [roCutoffMonth, setRoCutoffMonth] = useState(db.rollOverPolicy.cutoffMonth ?? 3);
  const [roCutoffDay, setRoCutoffDay] = useState(db.rollOverPolicy.cutoffDay ?? 31);

  // 0b. Next-FY Booking Window Opening Week (Default: ISO Week 47) & December Restriction Toggle
  const [openingWeekInput, setOpeningWeekInput] = useState(
    db.bookingWindowPolicy?.nextFyOpeningWeek ?? 47
  );
  const [simDateInput, setSimDateInput] = useState(
    db.bookingWindowPolicy?.simulatedTodayIso ?? ''
  );
  const [blockDecInput, setBlockDecInput] = useState(
    Boolean(db.bookingWindowPolicy?.blockDecemberBooking)
  );

  useEffect(() => {
    setRoEnabled(db.rollOverPolicy.enabled);
    setRoMaxDays(db.rollOverPolicy.maxCarryOverDays);
    setRoEnforceCutoff(db.rollOverPolicy.enforceExpiryCutoff);
    setRoCutoffMonth(db.rollOverPolicy.cutoffMonth);
    setRoCutoffDay(db.rollOverPolicy.cutoffDay);
  }, [db.rollOverPolicy]);

  useEffect(() => {
    setOpeningWeekInput(db.bookingWindowPolicy?.nextFyOpeningWeek ?? 47);
    setSimDateInput(db.bookingWindowPolicy?.simulatedTodayIso ?? '');
    setBlockDecInput(Boolean(db.bookingWindowPolicy?.blockDecemberBooking));
  }, [db.bookingWindowPolicy]);

  const maxDaysInCutoffMonth = useMemo(() => {
    const m = Math.max(1, Math.min(12, Number(roCutoffMonth) || 3));
    return new Date(2027, m, 0).getDate();
  }, [roCutoffMonth]);

  const handleSaveRollOverPolicy = (e) => {
    e.preventDefault();
    const clampedDays = Math.max(0, Math.min(30, Number(roMaxDays) || 0));
    const clampedMonth = Math.max(1, Math.min(12, Number(roCutoffMonth) || 3));
    const maxDay = new Date(2027, clampedMonth, 0).getDate();
    const clampedDay = Math.max(1, Math.min(maxDay, Number(roCutoffDay) || 31));

    const nextPolicy = {
      enabled: Boolean(roEnabled),
      maxCarryOverDays: clampedDays,
      enforceExpiryCutoff: Boolean(roEnforceCutoff),
      cutoffMonth: clampedMonth,
      cutoffDay: clampedDay,
    };

    apiClient({
      method: 'PUT',
      endpoint: '/api/v1/admin/roll-over-policy',
      allowedRoles: ['ADMIN'],
      payload: nextPolicy,
      handler: () => {
        const cutoffPreview = formatCutoffLabel('FY2027', nextPolicy);
        const summaryMsg = nextPolicy.enabled
          ? `Enabled roll-over up to ${clampedDays} days${
              nextPolicy.enforceExpiryCutoff
                ? ` with expiry cutoff on ${cutoffPreview} of the new FY.`
                : ' with no expiry cutoff.'
            }`
          : 'Disabled annual leave roll-over across the organization.';

        setDb((prev) => ({
          ...prev,
          rollOverPolicy: nextPolicy,
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (ADMIN)`,
              action: 'ROLLOVER_POLICY_UPDATED',
              target: 'Organization Leave Roll-Over Policy',
              details: summaryMsg,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast('SUCCESS', 'Roll-Over Policy Updated', summaryMsg);
        return { status: 200, summary: summaryMsg };
      },
    });
  };

  const handleSaveBookingWindowPolicy = (e) => {
    e.preventDefault();
    const clampedWeek = Math.max(1, Math.min(53, Number(openingWeekInput) || 47));
    const cleanedSimDate = simDateInput.trim();
    const nextWindowPolicy = {
      nextFyOpeningWeek: clampedWeek,
      simulatedTodayIso: cleanedSimDate,
      blockDecemberBooking: Boolean(blockDecInput),
    };

    apiClient({
      method: 'PUT',
      endpoint: '/api/v1/admin/booking-window-policy',
      allowedRoles: ['ADMIN'],
      payload: nextWindowPolicy,
      handler: () => {
        const preview2027 = evaluateNextFyBookingWindow('FY2027', nextWindowPolicy);
        const detail = `Next-FY opening week: ISO Week ${clampedWeek} (FY2027 opens ${preview2027.openingDateLabel}). December booking: ${
          nextWindowPolicy.blockDecemberBooking ? 'PREVENTED' : 'ALLOWED (Relaxed)'
        }.${
          cleanedSimDate
            ? ` QA reference date set to ${cleanedSimDate} (Week ${preview2027.currentIsoWeek}).`
            : ' Using live system clock.'
        }`;

        setDb((prev) => ({
          ...prev,
          bookingWindowPolicy: nextWindowPolicy,
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (ADMIN)`,
              action: 'BOOKING_WINDOW_POLICY_UPDATED',
              target: 'Booking Window & December Restriction Policy',
              details: detail,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast('SUCCESS', 'Booking Policy Updated', detail);
        return { status: 200, summary: detail };
      },
    });
  };

  // 0c. Bulk CSV / Excel Employee & Hierarchy Import State
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkFileName, setBulkFileName] = useState('');
  const [isParsingFile, setIsParsingFile] = useState(false);

  const handleDownloadCsvTemplate = () => {
    const sampleCsv = [
      'Staff ID,Full Name,Email,Role,Department,Unit,Team,Entitled Days,Is Dept Head,Is Unit Head,Is Team Lead',
      'STF-101,Amina Yusuf,amina.yusuf@aethelgard.io,EMPLOYEE,Data & AI,Data Engineering Unit,Streaming Pipelines Team,22,No,No,Yes',
      'STF-102,Babatunde Lawal,babatunde.lawal@aethelgard.io,EMPLOYEE,Data & AI,Data Engineering Unit,Streaming Pipelines Team,20,No,Yes,No',
      'STF-103,Chioma Nwosu,chioma.nwosu@aethelgard.io,EMPLOYEE,Data & AI,Applied ML Unit,NLP Research Team,25,Yes,No,No',
    ].join('\n');
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'employee_hierarchy_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingFile(true);
    setBulkFileName(file.name);

    try {
      const lowerName = file.name.toLowerCase();
      let rawRows = [];

      if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
        const text = await file.text();
        rawRows = parseCsvRows(text);
      } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        // Dynamically load SheetJS (xlsx) if not yet present on window
        if (!(window as any).XLSX) {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
            script.onload = resolve;
            script.onerror = () =>
              reject(new Error('Could not load Excel parser. Please upload a .csv file or check network access.'));
            document.head.appendChild(script);
          });
        }
        const buffer = await file.arrayBuffer();
        const workbook = (window as any).XLSX.read(buffer, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        rawRows = (window as any).XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      } else {
        throw new Error('Unsupported file format. Upload .csv, .xlsx, or .xls.');
      }

      if (!rawRows.length) {
        throw new Error('The uploaded file contains no data rows.');
      }

      const pickCol = (row, aliases) => {
        const keys = Object.keys(row);
        for (const alias of aliases) {
          const found = keys.find((k) => k.trim().toLowerCase() === alias.toLowerCase());
          if (found !== undefined && String(row[found]).trim() !== '') {
            return String(row[found]).trim();
          }
        }
        return '';
      };

      const existingDeptNames = new Set(db.departments.map((d) => d.name.trim().toLowerCase()));
      const existingUnitKeys = new Set(
        db.units.map((u) => {
          const dName = db.departments.find((d) => d.id === u.deptId)?.name || '';
          return `${dName.trim().toLowerCase()}::${u.name.trim().toLowerCase()}`;
        })
      );
      const existingTeamKeys = new Set(
        db.teams.map((t) => {
          const uObj = db.units.find((u) => u.id === t.unitId);
          const dName = db.departments.find((d) => d.id === uObj?.deptId)?.name || '';
          return `${dName.trim().toLowerCase()}::${(uObj?.name || '').trim().toLowerCase()}::${t.name
            .trim()
            .toLowerCase()}`;
        })
      );

      const newDeptsSet = new Set();
      const newUnitsSet = new Set();
      const newTeamsSet = new Set();
      const parsedRecords = [];
      const rowErrors = [];

      rawRows.forEach((r, idx) => {
        const rowNum = idx + 2;
        const staffId = pickCol(r, ['Staff ID', 'StaffID', 'Employee ID', 'ID']) || `STF-${Date.now().toString().slice(-3)}-${idx + 1}`;
        const name = pickCol(r, ['Full Name', 'Name', 'Employee Name']);
        const email = pickCol(r, ['Email', 'Work Email', 'Email Address']);
        const rawRole = pickCol(r, ['Role', 'System Role']).toUpperCase();
        const deptName = pickCol(r, ['Department', 'Dept']);
        const unitName = pickCol(r, ['Unit']);
        const teamName = pickCol(r, ['Team']);
        const entitledRaw = pickCol(r, ['Entitled Days', 'Entitlement', 'Days', 'Annual Days']);
        const entitledDays = entitledRaw !== '' && !Number.isNaN(Number(entitledRaw)) ? Math.max(0, Math.min(60, Number(entitledRaw))) : 20;

        const isDeptHead = parseBooleanFlag(pickCol(r, ['Is Dept Head', 'Dept Head', 'HoD', 'Is HoD']));
        const isUnitHead = parseBooleanFlag(pickCol(r, ['Is Unit Head', 'Unit Head']));
        const isTeamLead = parseBooleanFlag(pickCol(r, ['Is Team Lead', 'Team Lead']));

        if (!name || !deptName || !unitName || !teamName) {
          rowErrors.push(`Row ${rowNum}: Missing required field(s) (Full Name, Department, Unit, or Team).`);
          return;
        }

        const dKey = deptName.toLowerCase();
        const uKey = `${dKey}::${unitName.toLowerCase()}`;
        const tKey = `${uKey}::${teamName.toLowerCase()}`;

        if (!existingDeptNames.has(dKey)) newDeptsSet.add(deptName);
        if (!existingUnitKeys.has(uKey)) newUnitsSet.add(`${deptName} → ${unitName}`);
        if (!existingTeamKeys.has(tKey)) newTeamsSet.add(`${deptName} → ${unitName} → ${teamName}`);

        const validRoles = ['ADMIN', 'HR', 'HOD', 'UNIT_HEAD', 'TEAM_LEAD', 'EMPLOYEE'];
        const role = validRoles.includes(rawRole) ? rawRole : 'EMPLOYEE';

        parsedRecords.push({
          staffId,
          name,
          email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@aethelgard.io`,
          role,
          deptName,
          unitName,
          teamName,
          entitledDays,
          isDeptHead,
          isUnitHead,
          isTeamLead,
        });
      });

      setBulkPreview({
        records: parsedRecords,
        errors: rowErrors,
        newDepts: Array.from(newDeptsSet),
        newUnits: Array.from(newUnitsSet),
        newTeams: Array.from(newTeamsSet),
      });
    } catch (err) {
      triggerToast('ERROR', 'File Parse Error', err.message || 'Unable to parse uploaded spreadsheet.');
      setBulkPreview(null);
    } finally {
      setIsParsingFile(false);
      e.target.value = '';
    }
  };

  const handleCommitBulkImport = () => {
    if (!bulkPreview || bulkPreview.records.length === 0) return;

    apiClient({
      method: 'POST',
      endpoint: '/api/v1/admin/employees/bulk-import',
      allowedRoles: ['ADMIN'],
      payload: {
        fileName: bulkFileName,
        totalRows: bulkPreview.records.length,
        newDepartments: bulkPreview.newDepts.length,
        newUnits: bulkPreview.newUnits.length,
        newTeams: bulkPreview.newTeams.length,
      },
      handler: () => {
        setDb((prev) => {
          const nextDepts = [...prev.departments];
          const nextUnits = [...prev.units];
          const nextTeams = [...prev.teams];
          let nextEmployees = [...prev.employees];

          const findOrCreateDept = (dName) => {
            let found = nextDepts.find((d) => d.name.trim().toLowerCase() === dName.trim().toLowerCase());
            if (!found) {
              found = {
                id: `dept-${Date.now().toString(36)}-${nextDepts.length + 1}`,
                name: dName.trim(),
                code: dName.trim().slice(0, 3).toUpperCase(),
                hodId: '',
              };
              nextDepts.push(found);
            }
            return found;
          };

          const findOrCreateUnit = (deptId, uName) => {
            let found = nextUnits.find(
              (u) => u.deptId === deptId && u.name.trim().toLowerCase() === uName.trim().toLowerCase()
            );
            if (!found) {
              found = {
                id: `unit-${Date.now().toString(36)}-${nextUnits.length + 1}`,
                deptId,
                name: uName.trim(),
                unitHeadId: '',
              };
              nextUnits.push(found);
            }
            return found;
          };

          const findOrCreateTeam = (unitId, tName) => {
            let found = nextTeams.find(
              (t) => t.unitId === unitId && t.name.trim().toLowerCase() === tName.trim().toLowerCase()
            );
            if (!found) {
              found = {
                id: `team-${Date.now().toString(36)}-${nextTeams.length + 1}`,
                unitId,
                name: tName.trim(),
                teamLeadId: '',
              };
              nextTeams.push(found);
            }
            return found;
          };

          let createdCount = 0;
          let updatedCount = 0;

          bulkPreview.records.forEach((rec, idx) => {
            const deptObj = findOrCreateDept(rec.deptName);
            const unitObj = findOrCreateUnit(deptObj.id, rec.unitName);
            const teamObj = findOrCreateTeam(unitObj.id, rec.teamName);

            const existingIdx = nextEmployees.findIndex(
              (e) =>
                e.staffId.trim().toLowerCase() === rec.staffId.trim().toLowerCase() ||
                e.email.trim().toLowerCase() === rec.email.trim().toLowerCase()
            );

            let empId;
            if (existingIdx >= 0) {
              const existing = nextEmployees[existingIdx];
              empId = existing.id;
              nextEmployees[existingIdx] = {
                ...existing,
                name: rec.name,
                email: rec.email,
                role: rec.role !== 'EMPLOYEE' ? rec.role : existing.role,
                deptId: deptObj.id,
                unitId: unitObj.id,
                teamId: teamObj.id,
                entitlements: {
                  ...existing.entitlements,
                  FY2026: rec.entitledDays,
                  FY2027: rec.entitledDays,
                },
              };
              updatedCount++;
            } else {
              empId = `emp-${Date.now().toString(36)}-${idx + 1}`;
              nextEmployees.push({
                id: empId,
                staffId: rec.staffId,
                name: rec.name,
                email: rec.email,
                role: rec.role,
                title: rec.isDeptHead
                  ? `Head of ${deptObj.name}`
                  : rec.isUnitHead
                  ? `Unit Head, ${unitObj.name}`
                  : rec.isTeamLead
                  ? `Team Lead, ${teamObj.name}`
                  : 'Staff Member',
                deptId: deptObj.id,
                unitId: unitObj.id,
                teamId: teamObj.id,
                avatarColor: 'bg-indigo-600',
                entitlements: {
                  FY2026: rec.entitledDays,
                  FY2027: rec.entitledDays,
                },
              });
              createdCount++;
            }

            // Apply optional leadership designations from file
            if (rec.isDeptHead) deptObj.hodId = empId;
            if (rec.isUnitHead) unitObj.unitHeadId = empId;
            if (rec.isTeamLead) teamObj.teamLeadId = empId;
          });

          nextEmployees = syncLeadershipRoles(nextEmployees, nextDepts, nextUnits, nextTeams);

          const summary = `Bulk imported "${bulkFileName}": ${createdCount} created, ${updatedCount} updated; auto-created ${bulkPreview.newDepts.length} Dept(s), ${bulkPreview.newUnits.length} Unit(s), ${bulkPreview.newTeams.length} Team(s).`;

          return {
            ...prev,
            departments: nextDepts,
            units: nextUnits,
            teams: nextTeams,
            employees: nextEmployees,
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                timestamp: nowStamp(),
                actor: `${currentUser.name} (ADMIN)`,
                action: 'BULK_EMPLOYEE_HIERARCHY_IMPORT',
                target: `${bulkFileName}`,
                details: summary,
              },
              ...prev.auditLogs,
            ],
          };
        });

        triggerToast(
          'SUCCESS',
          'Bulk Import Complete',
          `Processed ${bulkPreview.records.length} employee record(s) and updated hierarchy & leadership seats.`
        );
        setBulkPreview(null);
        setBulkFileName('');
        return { status: 201, summary: `Committed ${bulkPreview.records.length} records from ${bulkFileName}` };
      },
    });
  };

  // 1. New Employee Provisioning Form
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empStaffId, setEmpStaffId] = useState(`STF-0${db.employees.length + 1}`);
  const [empTitle, setEmpTitle] = useState('');
  const [empRole, setEmpRole] = useState('EMPLOYEE');
  const [empDeptId, setEmpDeptId] = useState(db.departments[0]?.id || '');
  const [empUnitId, setEmpUnitId] = useState(db.units[0]?.id || '');
  const [empTeamId, setEmpTeamId] = useState(db.teams[0]?.id || '');
  const [empEntitledDays, setEmpEntitledDays] = useState(20);

  // Cascade Dept => Unit => Team selections cleanly
  const filteredUnitsForForm = useMemo(
    () => db.units.filter((u) => u.deptId === empDeptId),
    [db.units, empDeptId]
  );
  const filteredTeamsForForm = useMemo(
    () => db.teams.filter((t) => t.unitId === empUnitId),
    [db.teams, empUnitId]
  );

  // 2. Structural Creation Forms (Dept / Unit / Team)
  const [newDeptName, setNewDeptName] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDeptId, setNewUnitDeptId] = useState(db.departments[0]?.id || '');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamUnitId, setNewTeamUnitId] = useState(db.units[0]?.id || '');

  const handleCreateEmployee = (e) => {
    e.preventDefault();
    if (!empName.trim() || !empDeptId || !empUnitId || !empTeamId) {
      triggerToast('ERROR', 'Incomplete Hierarchy', 'Please select Dept => Unit => Team for the employee.');
      return;
    }

    apiClient({
      method: 'POST',
      endpoint: '/api/v1/admin/employees',
      allowedRoles: ['ADMIN'],
      payload: {
        name: empName.trim(),
        staffId: empStaffId.trim(),
        role: empRole,
        deptId: empDeptId,
        unitId: empUnitId,
        teamId: empTeamId,
        entitledDays: Number(empEntitledDays),
      },
      handler: () => {
        const newEmp = {
          id: `emp-${Date.now().toString().slice(-4)}`,
          staffId: empStaffId.trim() || `STF-${db.employees.length + 1}`,
          name: empName.trim(),
          email: empEmail.trim() || `${empName.trim().toLowerCase().replace(/\s+/g, '.')}@aethelgard.io`,
          role: empRole,
          title: empTitle.trim() || 'Specialist',
          deptId: empDeptId,
          unitId: empUnitId,
          teamId: empTeamId,
          avatarColor: 'bg-indigo-600',
          entitlements: {
            FY2026: Number(empEntitledDays) || 20,
            FY2027: Number(empEntitledDays) || 20,
          },
        };

        setDb((prev) => ({
          ...prev,
          employees: [...prev.employees, newEmp],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (ADMIN)`,
              action: 'EMPLOYEE_PROVISIONED',
              target: `${newEmp.name} (${newEmp.staffId})`,
              details: `Created profile with role ${newEmp.role}, path ${empDeptId} => ${empUnitId} => ${empTeamId}, entitled ${empEntitledDays} days.`,
            },
            ...prev.auditLogs,
          ],
        }));

        triggerToast('SUCCESS', 'Employee Profile Created', `${newEmp.name} (${newEmp.staffId}) provisioned.`);
        setEmpName('');
        setEmpEmail('');
        setEmpTitle('');
        setEmpStaffId(`STF-0${db.employees.length + 2}`);
        return { status: 201, summary: `Provisioned employee ${newEmp.id}` };
      },
    });
  };

  // Reassign an existing employee's Dept => Unit => Team or Entitlements
  const handleReassignEmployeeHierarchy = (empId, nextDeptId, nextUnitId, nextTeamId) => {
    const emp = db.employees.find((e) => e.id === empId);
    apiClient({
      method: 'PATCH',
      endpoint: `/api/v1/admin/employees/${empId}/hierarchy`,
      allowedRoles: ['ADMIN'],
      payload: { deptId: nextDeptId, unitId: nextUnitId, teamId: nextTeamId },
      handler: () => {
        setDb((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empId ? { ...e, deptId: nextDeptId, unitId: nextUnitId, teamId: nextTeamId } : e
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (ADMIN)`,
              action: 'EMPLOYEE_HIERARCHY_UPDATED',
              target: `${emp?.name}`,
              details: `Assigned path: ${nextDeptId} => ${nextUnitId} => ${nextTeamId}.`,
            },
            ...prev.auditLogs,
          ],
        }));
        triggerToast('SUCCESS', 'Hierarchy Updated', `Updated Dept => Unit => Team for ${emp?.name}.`);
        return { status: 200, summary: `Updated hierarchy for ${empId}` };
      },
    });
  };

  const handleUpdateEntitlement = (empId, daysVal) => {
    const parsed = Math.max(0, Math.min(60, Number(daysVal) || 0));
    const emp = db.employees.find((e) => e.id === empId);
    apiClient({
      method: 'PATCH',
      endpoint: `/api/v1/admin/employees/${empId}/entitlement`,
      allowedRoles: ['ADMIN'],
      payload: { fy: selectedFY, entitledDays: parsed },
      handler: () => {
        setDb((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empId
              ? { ...e, entitlements: { ...e.entitlements, [selectedFY]: parsed } }
              : e
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (ADMIN)`,
              action: 'ENTITLEMENT_SET',
              target: `${emp?.name} (${selectedFY})`,
              details: `Set annual leave entitlement to ${parsed} days for ${selectedFY}.`,
            },
            ...prev.auditLogs,
          ],
        }));
        triggerToast('SUCCESS', 'Entitlement Updated', `${emp?.name}: ${parsed} days (${selectedFY}).`);
        return { status: 200, summary: `Set ${empId} entitlement to ${parsed}` };
      },
    });
  };

  // Email a password-reset link to a provisioned employee (admin action).
  const handleSendPasswordReset = async (emp) => {
    if (!emp?.email) {
      triggerToast('ERROR', 'Reset Failed', 'This employee has no email on file.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(emp.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      triggerToast('ERROR', 'Reset Failed', error.message);
      return;
    }
    triggerToast('SUCCESS', 'Reset Email Sent', `Password reset link emailed to ${emp.name} (${emp.email}).`);
  };

  // Designate Dept Head, Unit Head, or Team Lead
  const handleAssignLeadership = (level, entityId, leaderEmpId) => {
    const leader = db.employees.find((e) => e.id === leaderEmpId);
    apiClient({
      method: 'PATCH',
      endpoint: `/api/v1/admin/leadership/${level.toLowerCase()}`,
      allowedRoles: ['ADMIN'],
      payload: { level, entityId, leaderEmployeeId: leaderEmpId },
      handler: () => {
        setDb((prev) => {
          const updatedDepts =
            level === 'DEPT'
              ? prev.departments.map((d) => (d.id === entityId ? { ...d, hodId: leaderEmpId } : d))
              : prev.departments;
          const updatedUnits =
            level === 'UNIT'
              ? prev.units.map((u) => (u.id === entityId ? { ...u, unitHeadId: leaderEmpId } : u))
              : prev.units;
          const updatedTeams =
            level === 'TEAM'
              ? prev.teams.map((t) => (t.id === entityId ? { ...t, teamLeadId: leaderEmpId } : t))
              : prev.teams;

          // Promote employee role if they were a regular EMPLOYEE
          const updatedEmployees = syncLeadershipRoles(
            prev.employees,
            updatedDepts,
            updatedUnits,
            updatedTeams
          );

          return {
            ...prev,
            departments: updatedDepts,
            units: updatedUnits,
            teams: updatedTeams,
            employees: updatedEmployees,
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                timestamp: nowStamp(),
                actor: `${currentUser.name} (ADMIN)`,
                action: `SET_${level}_HEAD`,
                target: `${entityId}`,
                details: `Designated ${leader?.name || 'Unassigned'} as ${
                  level === 'DEPT' ? 'Dept Head (HoD)' : level === 'UNIT' ? 'Unit Head' : 'Team Lead'
                } & synchronized RBAC roles.`,
              },
              ...prev.auditLogs,
            ],
          };
        });

        triggerToast(
          'SUCCESS',
          'Leadership & Roles Synced',
          `${leader?.name || 'Unassigned'} set as ${
            level === 'DEPT' ? 'Dept Head' : level === 'UNIT' ? 'Unit Head' : 'Team Lead'
          }.`
        );
        return { status: 200, summary: `Assigned ${level} leader -> ${leaderEmpId || 'NONE'}` };
      },
    });
  };

  const handleAddOrgNode = (type, e) => {
    e.preventDefault();
    if (type === 'DEPT' && newDeptName.trim()) {
      const id = `dept-${Date.now().toString().slice(-4)}`;
      const code = newDeptName.trim().slice(0, 3).toUpperCase();
      apiClient({
        method: 'POST',
        endpoint: '/api/v1/admin/departments',
        allowedRoles: ['ADMIN'],
        payload: { name: newDeptName.trim(), code },
        handler: () => {
          setDb((prev) => ({
            ...prev,
            departments: [...prev.departments, { id, name: newDeptName.trim(), code, hodId: '' }],
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                timestamp: nowStamp(),
                actor: `${currentUser.name} (ADMIN)`,
                action: 'DEPARTMENT_CREATED',
                target: `${newDeptName.trim()} (${code})`,
                details: `Created Department "${newDeptName.trim()}" (${code}).`,
              },
              ...prev.auditLogs,
            ],
          }));
          triggerToast('SUCCESS', 'Department Created', `Added Department "${newDeptName.trim()}".`);
          setNewDeptName('');
          return { status: 201, summary: `Created department ${id}` };
        },
      });
    } else if (type === 'UNIT' && newUnitName.trim() && newUnitDeptId) {
      const id = `unit-${Date.now().toString().slice(-4)}`;
      apiClient({
        method: 'POST',
        endpoint: '/api/v1/admin/units',
        allowedRoles: ['ADMIN'],
        payload: { name: newUnitName.trim(), deptId: newUnitDeptId },
        handler: () => {
          setDb((prev) => ({
            ...prev,
            units: [...prev.units, { id, deptId: newUnitDeptId, name: newUnitName.trim(), unitHeadId: '' }],
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                timestamp: nowStamp(),
                actor: `${currentUser.name} (ADMIN)`,
                action: 'UNIT_CREATED',
                target: newUnitName.trim(),
                details: `Created Unit "${newUnitName.trim()}" under ${newUnitDeptId}.`,
              },
              ...prev.auditLogs,
            ],
          }));
          triggerToast('SUCCESS', 'Unit Created', `Added Unit "${newUnitName.trim()}".`);
          setNewUnitName('');
          return { status: 201, summary: `Created unit ${id}` };
        },
      });
    } else if (type === 'TEAM' && newTeamName.trim() && newTeamUnitId) {
      const id = `team-${Date.now().toString().slice(-4)}`;
      apiClient({
        method: 'POST',
        endpoint: '/api/v1/admin/teams',
        allowedRoles: ['ADMIN'],
        payload: { name: newTeamName.trim(), unitId: newTeamUnitId },
        handler: () => {
          setDb((prev) => ({
            ...prev,
            teams: [...prev.teams, { id, unitId: newTeamUnitId, name: newTeamName.trim(), teamLeadId: '' }],
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                timestamp: nowStamp(),
                actor: `${currentUser.name} (ADMIN)`,
                action: 'TEAM_CREATED',
                target: newTeamName.trim(),
                details: `Created Team "${newTeamName.trim()}" under ${newTeamUnitId}.`,
              },
              ...prev.auditLogs,
            ],
          }));
          triggerToast('SUCCESS', 'Team Created', `Added Team "${newTeamName.trim()}".`);
          setNewTeamName('');
          return { status: 201, summary: `Created team ${id}` };
        },
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border border-slate-800">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-400">
            System & Development Administration
          </span>
          <h2 className="text-lg font-bold mt-0.5">Organization Provisioning, Hierarchy & Leadership Centre</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Strictly separated from HR Operations: create profiles, map Dept ⇒ Unit ⇒ Team, set entitlements, and assign heads.
          </p>
        </div>
        <button
          onClick={onEditOrgClick}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white"
        >
          <Edit3 className="w-3.5 h-3.5" /> Edit Organization Name
        </button>
      </div>

      {/* SECTION 0: OPTIONAL OUTSTANDING LEAVE ROLL-OVER & EXPIRY CUTOFF POLICY */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Outstanding Leave Roll-Over & Expiry Cutoff Policy (Optional)
              </h3>
              <p className="text-xs text-slate-500">
                Configure whether unused annual leave carries over into the new Financial Year and when carried-over days expire
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              db.rollOverPolicy.enabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {db.rollOverPolicy.enabled
              ? `Active: Max ${db.rollOverPolicy.maxCarryOverDays} Days${
                  db.rollOverPolicy.enforceExpiryCutoff
                    ? ` • Expires ${formatCutoffLabel('FY2027', db.rollOverPolicy)}`
                    : ' • No Expiry'
                }`
              : 'Roll-Over Disabled'}
          </span>
        </div>

        <form onSubmit={handleSaveRollOverPolicy} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-800">Enable Leave Roll-Over</span>
              <input
                type="checkbox"
                checked={roEnabled}
                onChange={(e) => setRoEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
            </label>
            <p className="text-[11px] text-slate-500">
              Allow unused leave days to carry into the next Financial Year.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <label className="block text-xs font-bold text-slate-800">Max Carry-Over Days</label>
            <input
              type="number"
              min={0}
              max={30}
              disabled={!roEnabled}
              value={roMaxDays}
              onChange={(e) => setRoMaxDays(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-1.5 text-xs font-bold"
            />
            <p className="text-[11px] text-slate-500">Cap per employee entering a new FY.</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                <Hourglass className="w-3.5 h-3.5 text-amber-600" /> Enforce Expiry Cutoff
              </span>
              <input
                type="checkbox"
                disabled={!roEnabled}
                checked={roEnforceCutoff}
                onChange={(e) => setRoEnforceCutoff(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
            </label>
            <div className="flex items-center gap-2">
              <select
                disabled={!roEnabled || !roEnforceCutoff}
                value={roCutoffMonth}
                onChange={(e) => setRoCutoffMonth(Number(e.target.value))}
                className="flex-1 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2 py-1 text-xs font-semibold"
              >
                {MONTH_NAMES_SHORT.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={maxDaysInCutoffMonth}
                disabled={!roEnabled || !roEnforceCutoff}
                value={roCutoffDay}
                onChange={(e) => setRoCutoffDay(Number(e.target.value))}
                className="w-16 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-2 py-1 text-xs font-bold text-center"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Save Roll-Over Policy
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 0B: NEXT-FY BOOKING WINDOW OPENING WEEK & DECEMBER BOOKING TOGGLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Booking Window & December Leave Restriction Policy
              </h3>
              <p className="text-xs text-slate-500">
                Control next-FY opening ISO week (default: Week 47) and prevent or relax December annual leave bookings
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                db.bookingWindowPolicy?.blockDecemberBooking
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              December Booking: {db.bookingWindowPolicy?.blockDecemberBooking ? 'PREVENTED' : 'ALLOWED'}
            </span>
            {(() => {
              const fy27Status = evaluateNextFyBookingWindow('FY2027', db.bookingWindowPolicy);
              return (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    fy27Status.isOpen
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  FY2027 Status: {fy27Status.isOpen ? 'OPEN' : 'LOCKED'} (Opens Wk {fy27Status.openingWeek} •{' '}
                  {fy27Status.openingDateLabel})
                </span>
              );
            })()}
          </div>
        </div>

        <form onSubmit={handleSaveBookingWindowPolicy} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <label className="block text-xs font-bold text-slate-800">
              Next-FY Opening ISO Week (1–53)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={53}
                value={openingWeekInput}
                onChange={(e) => setOpeningWeekInput(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
              />
              <button
                type="button"
                onClick={() => setOpeningWeekInput(47)}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                Reset to Wk 47
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              In 2026, ISO Week {Math.max(1, Math.min(53, Number(openingWeekInput) || 47))} starts{' '}
              <strong>
                {(() => {
                  const d = getMondayOfIsoWeek(
                    2026,
                    Math.max(1, Math.min(53, Number(openingWeekInput) || 47))
                  );
                  return `${MONTH_NAMES_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
                })()}
              </strong>
              .
            </p>
          </div>

          {/* Toggle Off/On December Leave Booking */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-rose-600" /> Prevent December Leave
              </span>
              <input
                type="checkbox"
                checked={blockDecInput}
                onChange={(e) => setBlockDecInput(e.target.checked)}
                className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
              />
            </label>
            <p className="text-[11px] text-slate-500">
              {blockDecInput
                ? 'Blocked: Employees cannot book leave in December.'
                : 'Relaxed: Employees can book leave in December.'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-800">
                QA Reference Date Override
              </label>
              {simDateInput && (
                <button
                  type="button"
                  onClick={() => setSimDateInput('')}
                  className="text-[11px] font-semibold text-rose-600 hover:underline"
                >
                  Use Live Date
                </button>
              )}
            </div>
            <input
              type="date"
              value={simDateInput}
              onChange={(e) => setSimDateInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <p className="text-[11px] text-slate-500">
              Optional UAT clock override (e.g., <span className="font-mono">2026-10-15</span>).
            </p>
          </div>

          <div>
            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Save Booking Policy
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 0C: BULK EMPLOYEE PROFILING & HIERARCHY UPLOAD (CSV / EXCEL) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Bulk Employee Profiling & Hierarchy Upload (CSV / Excel)
              </h3>
              <p className="text-xs text-slate-500">
                Upload <code>.csv</code>, <code>.xlsx</code>, or <code>.xls</code> to profile staff, auto-create missing Departments ⇒ Units ⇒ Teams, and optionally designate Dept Head, Unit Head, or Team Lead
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" /> Download CSV Template
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs">
              <Upload className="w-3.5 h-3.5" />
              <span>{isParsingFile ? 'Parsing File...' : 'Upload CSV / Excel'}</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleBulkFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
          <strong>Supported Columns:</strong>{' '}
          <code>Staff ID</code>, <code>Full Name</code>, <code>Email</code>, <code>Role</code> (optional),{' '}
          <code>Department</code>, <code>Unit</code>, <code>Team</code>, <code>Entitled Days</code>, plus optional leadership flags:{' '}
          <code>Is Dept Head</code>, <code>Is Unit Head</code>, <code>Is Team Lead</code> (<code>Yes</code>/<code>No</code>).
        </div>

        {bulkPreview && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-bold text-slate-900">Preview: {bulkFileName}</span> —{' '}
                <span className="text-emerald-700 font-semibold">{bulkPreview.records.length} valid row(s)</span>
                {bulkPreview.errors.length > 0 && (
                  <span className="text-rose-600 font-semibold ml-2">({bulkPreview.errors.length} skipped)</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkPreview(null);
                    setBulkFileName('');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={bulkPreview.records.length === 0}
                  onClick={handleCommitBulkImport}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-bold shadow-xs"
                >
                  Confirm & Import {bulkPreview.records.length} Profile(s)
                </button>
              </div>
            </div>

            {(bulkPreview.newDepts.length > 0 ||
              bulkPreview.newUnits.length > 0 ||
              bulkPreview.newTeams.length > 0) && (
              <div className="rounded-lg bg-white border border-indigo-200 p-3 text-xs space-y-1">
                <p className="font-bold text-indigo-900">New Hierarchy Nodes to Auto-Create:</p>
                {bulkPreview.newDepts.length > 0 && (
                  <p className="text-slate-700">
                    • <strong>Departments ({bulkPreview.newDepts.length}):</strong> {bulkPreview.newDepts.join(', ')}
                  </p>
                )}
                {bulkPreview.newUnits.length > 0 && (
                  <p className="text-slate-700">
                    • <strong>Units ({bulkPreview.newUnits.length}):</strong> {bulkPreview.newUnits.join(', ')}
                  </p>
                )}
                {bulkPreview.newTeams.length > 0 && (
                  <p className="text-slate-700">
                    • <strong>Teams ({bulkPreview.newTeams.length}):</strong> {bulkPreview.newTeams.join(', ')}
                  </p>
                )}
              </div>
            )}

            {bulkPreview.errors.length > 0 && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800 space-y-0.5">
                {bulkPreview.errors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto bg-white rounded-lg border border-slate-200 max-h-56">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="px-3 py-2 font-bold">Staff ID</th>
                    <th className="px-3 py-2 font-bold">Full Name</th>
                    <th className="px-3 py-2 font-bold">Dept ⇒ Unit ⇒ Team</th>
                    <th className="px-3 py-2 font-bold">Entitled</th>
                    <th className="px-3 py-2 font-bold">Leadership Designation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bulkPreview.records.map((rec, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-mono">{rec.staffId}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{rec.name}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {rec.deptName} ⇒ {rec.unitName} ⇒ {rec.teamName}
                      </td>
                      <td className="px-3 py-2 font-bold">{rec.entitledDays}d</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {rec.isDeptHead && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Dept Head
                            </span>
                          )}
                          {rec.isUnitHead && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                              Unit Head
                            </span>
                          )}
                          {rec.isTeamLead && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                              Team Lead
                            </span>
                          )}
                          {!rec.isDeptHead && !rec.isUnitHead && !rec.isTeamLead && (
                            <span className="text-slate-400">{rec.role}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* SECTION A: CREATE EMPLOYEE PROFILE & ASSIGN DEPT => UNIT => TEAM */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCog className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Create Employee Profile & Hierarchy Assignment</h3>
            <p className="text-xs text-slate-500">
              Provision a new user account, map Department ⇒ Unit ⇒ Team, and set initial annual leave entitlement
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateEmployee} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              placeholder="e.g., Chinedu Okeke"
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Staff ID *</label>
            <input
              type="text"
              required
              value={empStaffId}
              onChange={(e) => setEmpStaffId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Work Email</label>
            <input
              type="email"
              placeholder="chinedu.okeke@aethelgard.io"
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">System Role</label>
            <select
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
            >
              <option value="EMPLOYEE">Employee (EMPLOYEE)</option>
              <option value="TEAM_LEAD">Team Lead (TEAM_LEAD)</option>
              <option value="UNIT_HEAD">Unit Head (UNIT_HEAD)</option>
              <option value="HOD">Head of Department (HOD)</option>
              <option value="HR">HR Operations (HR)</option>
              <option value="ADMIN">Dev Admin (ADMIN)</option>
            </select>
          </div>

          {/* Cascading Dept => Unit => Team */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">1. Department *</label>
            <select
              value={empDeptId}
              onChange={(e) => {
                const nextDept = e.target.value;
                setEmpDeptId(nextDept);
                const firstUnit = db.units.find((u) => u.deptId === nextDept);
                const nextUnitId = firstUnit?.id || '';
                setEmpUnitId(nextUnitId);
                const firstTeam = db.teams.find((t) => t.unitId === nextUnitId);
                setEmpTeamId(firstTeam?.id || '');
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {db.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">2. Unit *</label>
            <select
              value={empUnitId}
              onChange={(e) => {
                const nextUnit = e.target.value;
                setEmpUnitId(nextUnit);
                const firstTeam = db.teams.find((t) => t.unitId === nextUnit);
                setEmpTeamId(firstTeam?.id || '');
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {filteredUnitsForForm.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">3. Team *</label>
            <select
              value={empTeamId}
              onChange={(e) => setEmpTeamId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {filteredTeamsForForm.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Entitled Days ({selectedFY}) *
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                max={60}
                required
                value={empEntitledDays}
                onChange={(e) => setEmpEntitledDays(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
              />
              <button
                type="submit"
                className="flex-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 shadow-xs"
              >
                + Create Profile
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* SECTION B: DESIGNATE DEPT HEAD, UNIT HEAD & TEAM LEAD */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Set Dept Head (HoD) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">Set Dept Heads (HoD)</h3>
          </div>
          <div className="space-y-2.5">
            {db.departments.map((dept) => (
              <div key={dept.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-bold text-slate-800">{dept.name}</p>
                <select
                  value={dept.hodId || ''}
                  onChange={(e) => handleAssignLeadership('DEPT', dept.id, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">— Select Dept Head —</option>
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.staffId})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Set Unit Head */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-900">Set Unit Heads</h3>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {db.units.map((unit) => (
              <div key={unit.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-bold text-slate-800">{unit.name}</p>
                <select
                  value={unit.unitHeadId || ''}
                  onChange={(e) => handleAssignLeadership('UNIT', unit.id, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">— Select Unit Head —</option>
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.staffId})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Set Team Lead */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-cyan-600" />
            <h3 className="text-sm font-bold text-slate-900">Set Team Leads</h3>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {db.teams.map((team) => (
              <div key={team.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-bold text-slate-800">{team.name}</p>
                <select
                  value={team.teamLeadId || ''}
                  onChange={(e) => handleAssignLeadership('TEAM', team.id, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">— Select Team Lead —</option>
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.staffId})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION C: ADD STRUCTURAL NODES (DEPT / UNIT / TEAM) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <form
          onSubmit={(e) => handleAddOrgNode('DEPT', e)}
          className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
        >
          <h4 className="text-xs font-bold uppercase text-slate-500">Add Department</h4>
          <input
            type="text"
            placeholder="Department Name"
            value={newDeptName}
            onChange={(e) => setNewDeptName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            + Add Department
          </button>
        </form>

        <form
          onSubmit={(e) => handleAddOrgNode('UNIT', e)}
          className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
        >
          <h4 className="text-xs font-bold uppercase text-slate-500">Add Unit under Department</h4>
          <select
            value={newUnitDeptId}
            onChange={(e) => setNewUnitDeptId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            {db.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Unit Name"
            value={newUnitName}
            onChange={(e) => setNewUnitName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            + Add Unit
          </button>
        </form>

        <form
          onSubmit={(e) => handleAddOrgNode('TEAM', e)}
          className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
        >
          <h4 className="text-xs font-bold uppercase text-slate-500">Add Team under Unit</h4>
          <select
            value={newTeamUnitId}
            onChange={(e) => setNewTeamUnitId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            {db.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Team Name"
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            + Add Team
          </button>
        </form>
      </div>

      {/* SECTION D: EMPLOYEE DIRECTORY — EDIT DEPT => UNIT => TEAM & ENTITLED DAYS */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            Employee Hierarchy Mapping & Entitled Days ({selectedFY})
          </h3>
          <p className="text-xs text-slate-500">
            Reassign any employee's Department ⇒ Unit ⇒ Team path or modify their annual leave entitlement
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-3 font-bold">Employee</th>
                <th className="px-4 py-3 font-bold">Role</th>
                <th className="px-4 py-3 font-bold">Department</th>
                <th className="px-4 py-3 font-bold">Unit</th>
                <th className="px-4 py-3 font-bold">Team</th>
                <th className="px-4 py-3 font-bold text-right">Entitled Days</th>
                <th className="px-4 py-3 font-bold text-right">Password</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {db.employees.map((emp) => {
                const empUnits = db.units.filter((u) => u.deptId === emp.deptId);
                const empTeams = db.teams.filter((t) => t.unitId === emp.unitId);

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{emp.name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">{emp.staffId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono font-bold text-[11px]">
                        {emp.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={emp.deptId}
                        onChange={(e) => {
                          const nextDept = e.target.value;
                          const u = db.units.find((x) => x.deptId === nextDept);
                          const t = db.teams.find((x) => x.unitId === u?.id);
                          handleReassignEmployeeHierarchy(emp.id, nextDept, u?.id || '', t?.id || '');
                        }}
                        className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        {db.departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={emp.unitId}
                        onChange={(e) => {
                          const nextUnit = e.target.value;
                          const t = db.teams.find((x) => x.unitId === nextUnit);
                          handleReassignEmployeeHierarchy(emp.id, emp.deptId, nextUnit, t?.id || '');
                        }}
                        className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        {empUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={emp.teamId}
                        onChange={(e) =>
                          handleReassignEmployeeHierarchy(emp.id, emp.deptId, emp.unitId, e.target.value)
                        }
                        className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        {empTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={emp.entitlements[selectedFY] ?? 20}
                        onChange={(e) => handleUpdateEntitlement(emp.id, e.target.value)}
                        className="w-20 text-right font-bold rounded-lg border border-slate-300 px-2.5 py-1 text-slate-900"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleSendPasswordReset(emp)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200"
                        title="Email this user a password reset link"
                      >
                        Send Reset
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SUB-VIEW 5: HR OPERATIONS CONSOLE (SEPARATED FROM DEV ADMIN)
// - Manage Financial Year Public Holidays
// - Organization-Wide Leave Utilization & Burn-Rate Monitoring
// ============================================================================
function HrOperationsConsole({ db, setDb, selectedFY, currentUser, apiClient, triggerToast }) {
  const [holDate, setHolDate] = useState(FINANCIAL_YEARS[selectedFY].start);
  const [holName, setHolName] = useState('');

  const handleAddHoliday = (e) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    apiClient({
      method: 'POST',
      endpoint: '/api/v1/hr/holidays',
      allowedRoles: ['HR'],
      payload: { fy: selectedFY, date: holDate, name: holName.trim() },
      handler: () => {
        const newHol = { id: `hol-${Date.now()}`, fy: selectedFY, date: holDate, name: holName.trim() };
        setDb((prev) => ({
          ...prev,
          holidays: [...prev.holidays, newHol],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              timestamp: nowStamp(),
              actor: `${currentUser.name} (HR)`,
              action: 'PUBLIC_HOLIDAY_ADDED',
              target: `${newHol.name} (${newHol.date})`,
              details: `Added ${selectedFY} public holiday "${newHol.name}" on ${newHol.date}.`,
            },
            ...prev.auditLogs,
          ],
        }));
        setHolName('');
        triggerToast('SUCCESS', 'Public Holiday Added', `${newHol.name} (${newHol.date}) added to ${selectedFY}.`);
        return { status: 201, summary: `Added holiday ${newHol.date}` };
      },
    });
  };

  const fyHolidays = db.holidays.filter((h) => h.fy === selectedFY);

  return (
    <div className="space-y-6">
      <div className="bg-indigo-950 text-white rounded-2xl p-5 border border-indigo-800">
        <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
          Human Resources Operations Console
        </span>
        <h2 className="text-lg font-bold mt-0.5">People Policy, Public Holidays & Leave Utilization ({selectedFY})</h2>
        <p className="text-xs text-indigo-200 mt-0.5">
          HR manages holiday calendars, monitors organization-wide leave burn rates, and audits conflicts—distinct from Dev Admin system provisioning.
        </p>
      </div>

      {/* Holiday Calendar Manager */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">Public Holiday Calendar ({selectedFY})</h3>
        </div>

        <form onSubmit={handleAddHoliday} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Holiday Date</label>
            <input
              type="date"
              required
              min={FINANCIAL_YEARS[selectedFY].start}
              max={FINANCIAL_YEARS[selectedFY].end}
              value={holDate}
              onChange={(e) => setHolDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-bold text-slate-700 mb-1">Holiday Name</label>
            <input
              type="text"
              required
              placeholder="e.g., Eid-el-Fitr Holiday"
              value={holName}
              onChange={(e) => setHolName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
          >
            + Add Holiday
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
          {fyHolidays.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            >
              <div>
                <p className="font-bold text-slate-800">{h.name}</p>
                <p className="text-[11px] font-mono text-indigo-600">{h.date}</p>
              </div>
              <button
                onClick={() => {
                  apiClient({
                    method: 'DELETE',
                    endpoint: `/api/v1/hr/holidays/${h.id}`,
                    allowedRoles: ['HR'],
                    payload: { holidayId: h.id },
                    handler: () => {
                      setDb((prev) => ({
                        ...prev,
                        holidays: prev.holidays.filter((item) => item.id !== h.id),
                      }));
                      triggerToast('INFO', 'Holiday Removed', `Removed "${h.name}" from ${selectedFY}.`);
                      return { status: 200, summary: `Deleted holiday ${h.id}` };
                    },
                  });
                }}
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                title="Remove Holiday"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Organization-Wide Utilization Report (Includes Base + Rolled-Over Days) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Organization-Wide Entitlement & Roll-Over Utilization Report ({selectedFY})
            </h3>
            <p className="text-xs text-slate-500">
              Roll-Over Policy:{' '}
              {db.rollOverPolicy.enabled
                ? `Up to ${db.rollOverPolicy.maxCarryOverDays} days carried over${
                    db.rollOverPolicy.enforceExpiryCutoff
                      ? ` (Cutoff: ${formatCutoffLabel(selectedFY, db.rollOverPolicy)})`
                      : ' (No expiry cutoff)'
                  }`
                : 'Disabled by Dev Admin'}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-5 py-3 font-bold">Employee</th>
                <th className="px-5 py-3 font-bold">Department / Unit</th>
                <th className="px-5 py-3 font-bold text-right">Base</th>
                <th className="px-5 py-3 font-bold text-right">Rolled Over</th>
                <th className="px-5 py-3 font-bold text-right">Approved</th>
                <th className="px-5 py-3 font-bold text-right">Pending</th>
                <th className="px-5 py-3 font-bold text-right">Usable Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {db.employees.map((emp) => {
                const todayIso = formatLocalDate(new Date());
                const fyMeta = FINANCIAL_YEARS[selectedFY];
                const refIso = todayIso < fyMeta.start ? fyMeta.start : todayIso;
                const bal = calculateEmployeeFyBalance({
                  employee: emp,
                  fyKey: selectedFY,
                  leaves: db.leaves,
                  holidays: db.holidays,
                  rollOverPolicy: db.rollOverPolicy,
                  referenceDateIso: refIso,
                });
                const dept = db.departments.find((d) => d.id === emp.deptId)?.name;
                const unit = db.units.find((u) => u.id === emp.unitId)?.name;

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-bold text-slate-900">{emp.name}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {dept} • {unit}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{bal.baseEntitled}</td>
                    <td className="px-5 py-3 text-right font-semibold text-indigo-600">
                      +{bal.rolledOverGranted}
                      {bal.expiredRollOverDays > 0 && (
                        <span className="block text-[10px] text-rose-600">
                          (-{bal.expiredRollOverDays} exp)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-700">{bal.approvedDays}</td>
                    <td className="px-5 py-3 text-right font-bold text-amber-600">{bal.pendingDays}</td>
                    <td className="px-5 py-3 text-right font-bold text-slate-900">{bal.remaining}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SUB-VIEW 6: IMMUTABLE GOVERNANCE AUDIT TRAIL
// ============================================================================
function AuditTrailView({ auditLogs }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200">
        <h2 className="text-base font-bold text-slate-900">Governance & Compliance Audit Trail</h2>
        <p className="text-xs text-slate-500">
          Immutable log of Role Centre provisioning, leadership appointments, conflict overrides, and declines with reasons
        </p>
      </div>
      <div className="divide-y divide-slate-200">
        {auditLogs.map((log) => (
          <div
            key={log.id}
            className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-slate-100 text-slate-800">
                  {log.action}
                </span>
                <span className="font-bold text-slate-900">{log.actor}</span>
                <span className="text-slate-400">•</span>
                <span className="text-indigo-700 font-semibold">{log.target}</span>
              </div>
              <p className="text-slate-600">{log.details}</p>
            </div>
            <span className="text-slate-400 font-mono text-[11px] shrink-0">{log.timestamp}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// SHARED STATUS BADGE COMPONENT
// ============================================================================
function StatusBadge({ status, hasConflict, overrideApproved, utilizationStatus, reversedDays }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {status === 'APPROVED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
          <CheckCircle2 className="w-3 h-3" /> {overrideApproved ? 'Approved (Override)' : 'Approved'}
        </span>
      )}
      {status === 'PENDING' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
          <Clock className="w-3 h-3" /> Pending
        </span>
      )}
      {status === 'DECLINED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
          <XCircle className="w-3 h-3" /> Declined
        </span>
      )}
      {hasConflict && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <AlertTriangle className="w-3 h-3" /> Overlap Flagged
        </span>
      )}
      {utilizationStatus === 'DISCREPANCY_FLAGGED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white">
          <AlertTriangle className="w-3 h-3" /> Days Mismatch Flagged
        </span>
      )}
      {utilizationStatus === 'REVERSED_UNUSED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
          <RotateCcw className="w-3 h-3" /> Reversed ({reversedDays}d Restored)
        </span>
      )}
      {utilizationStatus === 'PARTIAL_REVERSED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">
          <RotateCcw className="w-3 h-3" /> Partial Reversal (+{reversedDays}d)
        </span>
      )}
      {utilizationStatus === 'RECONCILED' && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800">
          <UserCheck className="w-3 h-3" /> Utilization Verified
        </span>
      )}
    </div>
  );
}

export default function App() {
  return (
    <PlannerErrorBoundary>
      <AnnualLeavePlannerApp />
    </PlannerErrorBoundary>
  );
}

const FULLSTACK_BLUEPRINT_CODE = `// ============================================================================
// PRODUCTION FULL-STACK BACKEND BLUEPRINT (PostgreSQL / Prisma + Express RBAC)
// ============================================================================

// 1. schema.prisma
enum Role {
  ADMIN      // Dev Admin: Hierarchy, Leadership, Entitlements, Roll-Over Policy
  HR         // HR Operations: Holidays, Utilization Reports, Org-Wide Oversight
  HOD        // Dept Head: Scoped to assigned Department
  UNIT_HEAD  // Unit Head: Scoped to assigned Unit
  TEAM_LEAD  // Team Lead: Scoped to assigned Team/Unit
  EMPLOYEE   // Employee: Scoped to assigned Unit
}

model Organization {
  id                  String   @id @default(uuid())
  name                String
  rollOverEnabled     Boolean  @default(true)
  maxCarryOverDays    Int      @default(5)
  enforceExpiryCutoff Boolean  @default(true)
  cutoffMonth         Int      @default(3)   // 1-12 (e.g., 3 = March)
  cutoffDay           Int      @default(31)  // 1-31 (e.g., 31 = March 31)
  nextFyOpeningWeek   Int      @default(47)  // ISO Week 47 default for next-FY booking
  updatedAt           DateTime @updatedAt
}

// 2. Express RBAC & Unit Isolation Middleware (server/middleware/rbac.ts)
export function requireRole(allowedRoles: Role[]) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: '403_FORBIDDEN',
        message: \`Role \${req.user?.role} is not permitted to access \${req.originalUrl}\`,
      });
    }
    next();
  };
}

export function buildVisibilityWhereClause(user) {
  if (user.role === 'ADMIN' || user.role === 'HR') return {};
  if (user.role === 'HOD') return { employee: { deptId: user.deptId } };
  return { employee: { unitId: user.unitId } };
}`;