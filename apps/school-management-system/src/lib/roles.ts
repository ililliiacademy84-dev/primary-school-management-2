export const STAFF_ROLES = [
  'Super Administrator',
  'Administrator',
  'Supervisor',
  'School Director',
  'Registrar',
  'Teacher',
  'Homeroom Teacher',
  'Health Officer',
  'Report Officer',
  'EMIS Officer',
  'Accountant',
  'Principal',
  'Vice Principal',
  'Academic Coordinator',
  'Librarian',
  'Receptionist',
  'Gatekeeper',
  'Transport Manager',
  'Driver',
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = StaffRole | 'Parent' | 'Student';

export type Module =
  | 'dashboard'
  | 'students'
  | 'classes'
  | 'staff'
  | 'attendance'
  | 'health'
  | 'playground'
  | 'finance'
  | 'documents'
  | 'emis'
  | 'reports'
  | 'notifications'
  | 'academics'
  | 'classroom'
  | 'leave'
  | 'complaints'
  | 'admin'
  | 'inventory'
  | 'payroll'
  | 'transport'
  | 'admissions'
  | 'notices'
  | 'online'
  | 'campuses'
  | 'messages'
  | 'library'
  | 'hostel'
  | 'behaviour'
  | 'meetings'
  | 'frontdesk'
  | 'lessons'
  | 'assets'
  | 'accounts'
  | 'supervision';

type Access = 'r' | 'w';

export const ROLE_MODULES: Module[] = ['dashboard', 'students', 'classes', 'staff', 'attendance', 'health', 'playground', 'finance', 'documents', 'emis', 'reports', 'notifications', 'academics', 'classroom', 'leave', 'complaints', 'admin', 'inventory', 'payroll', 'transport', 'admissions', 'notices', 'online', 'campuses', 'messages', 'library', 'hostel', 'behaviour', 'meetings', 'frontdesk', 'lessons', 'assets', 'accounts', 'supervision'];

const ALL_WRITE: Partial<Record<Module, Access>> = {
  dashboard: 'r', students: 'w', classes: 'w', staff: 'w', attendance: 'w', health: 'w',
  playground: 'w', finance: 'w', documents: 'w', emis: 'w', reports: 'r', notifications: 'w', admin: 'w',
  academics: 'w', classroom: 'w', leave: 'w', complaints: 'w',
  inventory: 'w', payroll: 'w', transport: 'w', admissions: 'w', notices: 'w', online: 'w', campuses: 'w', messages: 'w',
  library: 'w', hostel: 'w', behaviour: 'w', meetings: 'w', frontdesk: 'w', lessons: 'w', assets: 'w', accounts: 'w', supervision: 'w',
};

export const PERMISSIONS: Record<Role, Partial<Record<Module, Access>>> = {
  'Super Administrator': ALL_WRITE,
  Administrator: {
    dashboard: 'r', students: 'r', classes: 'w', staff: 'w', attendance: 'r', documents: 'w', reports: 'r', notifications: 'w',
    academics: 'r', leave: 'w', complaints: 'w', admin: 'w', admissions: 'w', notices: 'w', campuses: 'r', messages: 'w',
    frontdesk: 'w', meetings: 'w', assets: 'r', supervision: 'r', finance: 'r',
  },
  Supervisor: {
    dashboard: 'r', students: 'r', classes: 'r', attendance: 'r', academics: 'r', classroom: 'r', lessons: 'r', reports: 'r',
    notifications: 'r', notices: 'r', leave: 'r', messages: 'w', supervision: 'w',
  },
  'School Director': {
    dashboard: 'r', students: 'r', classes: 'w', staff: 'w', attendance: 'r', playground: 'w',
    finance: 'r', documents: 'w', emis: 'r', reports: 'r', notifications: 'w',
    academics: 'w', classroom: 'r', leave: 'w', complaints: 'w',
    inventory: 'r', payroll: 'r', transport: 'w', admissions: 'w', notices: 'w', online: 'r', campuses: 'r', messages: 'w',
    library: 'r', hostel: 'w', behaviour: 'w', meetings: 'w', frontdesk: 'w', lessons: 'w', assets: 'w', accounts: 'r', supervision: 'w',
  },
  Registrar: {
    dashboard: 'r', students: 'w', classes: 'w', staff: 'r', attendance: 'r', documents: 'w',
    reports: 'r', notifications: 'r', academics: 'r', leave: 'r', complaints: 'r',
    admissions: 'w', transport: 'r', notices: 'r', online: 'r', messages: 'w', frontdesk: 'w', hostel: 'r',
  },
  Teacher: { dashboard: 'r', students: 'r', attendance: 'w', playground: 'w', notifications: 'r', academics: 'w', classroom: 'w', leave: 'r', notices: 'r', online: 'w', messages: 'w', behaviour: 'w', meetings: 'w', lessons: 'w', library: 'r' },
  'Homeroom Teacher': { dashboard: 'r', students: 'r', attendance: 'w', playground: 'w', notifications: 'r', academics: 'w', classroom: 'w', leave: 'r', reports: 'r', notices: 'r', online: 'w', messages: 'w', behaviour: 'w', meetings: 'w', lessons: 'w', library: 'r' },
  'Health Officer': { dashboard: 'r', students: 'r', health: 'w', reports: 'r', notifications: 'r', leave: 'r', notices: 'r' },
  'Report Officer': { dashboard: 'r', reports: 'r', notifications: 'r', academics: 'r', leave: 'r', notices: 'r' },
  'EMIS Officer': { dashboard: 'r', emis: 'w', reports: 'r', notifications: 'r', leave: 'r', notices: 'r' },
  Accountant: { dashboard: 'r', students: 'r', finance: 'w', reports: 'r', notifications: 'r', leave: 'r', notices: 'r', inventory: 'w', payroll: 'w', transport: 'r', messages: 'w', accounts: 'w', assets: 'w', hostel: 'r' },
  Principal: {
    dashboard: 'r', students: 'r', classes: 'w', staff: 'r', attendance: 'r', playground: 'w', documents: 'w', reports: 'r', notifications: 'w',
    academics: 'w', classroom: 'r', leave: 'w', complaints: 'w', admissions: 'r', notices: 'w', online: 'r', messages: 'w',
    behaviour: 'w', meetings: 'w', lessons: 'w', library: 'r', hostel: 'r', frontdesk: 'r', assets: 'r', supervision: 'w',
  },
  'Vice Principal': {
    dashboard: 'r', students: 'r', classes: 'r', staff: 'r', attendance: 'w', playground: 'w', reports: 'r', notifications: 'r',
    academics: 'w', classroom: 'r', leave: 'r', complaints: 'w', notices: 'w', online: 'r', messages: 'w', behaviour: 'w', meetings: 'w', lessons: 'w', supervision: 'w',
  },
  'Academic Coordinator': {
    dashboard: 'r', students: 'r', classes: 'r', attendance: 'r', reports: 'r', notifications: 'r', academics: 'w', classroom: 'w',
    leave: 'r', notices: 'w', online: 'w', messages: 'w', behaviour: 'w', lessons: 'w', meetings: 'r', supervision: 'w',
  },
  Librarian: { dashboard: 'r', students: 'r', library: 'w', notifications: 'r', notices: 'r', leave: 'r' },
  Receptionist: { dashboard: 'r', frontdesk: 'w', admissions: 'w', complaints: 'r', notifications: 'r', notices: 'r', leave: 'r', messages: 'w' },
  Gatekeeper: { dashboard: 'r', attendance: 'w', frontdesk: 'w', notifications: 'r', notices: 'r', leave: 'r' },
  'Transport Manager': { dashboard: 'r', transport: 'w', assets: 'r', notifications: 'r', notices: 'r', leave: 'r', messages: 'w' },
  Driver: { dashboard: 'r', transport: 'r', notifications: 'r', notices: 'r', leave: 'r' },
  Parent: {},
  Student: {},
};

export const canRead = (role: Role | null | undefined, m: Module) => !!role && !!PERMISSIONS[role][m];
export const canWrite = (role: Role | null | undefined, m: Module) => !!role && PERMISSIONS[role][m] === 'w';

export const FINANCE_ROLES: Role[] = ['Super Administrator', 'School Director', 'Accountant'];
export const HEALTH_ROLES: Role[] = ['Super Administrator', 'Health Officer'];

export const REPORT_TYPES = [
  'enrollment', 'registration', 'teachers', 'gender', 'grades', 'attendance',
  'health', 'playground', 'finance', 'academicYear', 'emis',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export function canSeeReport(role: Role | null | undefined, type: ReportType) {
  if (!role || !canRead(role, 'reports')) return false;
  if (type === 'health') return HEALTH_ROLES.includes(role);
  if (type === 'finance') return FINANCE_ROLES.includes(role);
  if (role === 'Health Officer') return false;
  if (role === 'Accountant') return false;
  return true;
}

/** Modules a parent or student opens (server functions scope them to their own children). */
export const FAMILY_MODULES: Module[] = ['academics', 'classroom', 'leave', 'complaints', 'notifications', 'notices', 'online'];
export const TEACHING_ROLES: Role[] = ['Teacher', 'Homeroom Teacher'];
export const LEAVE_REVIEWERS: Role[] = ['Super Administrator', 'School Director'];
