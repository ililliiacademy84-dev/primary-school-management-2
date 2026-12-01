import type { Module } from './roles';

export type FieldKind = 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select' | 'url' | 'phone' | 'email' | 'checkbox' | 'staff';
export type FieldDef = { key: string; label: string; kind: FieldKind; options?: string[]; required?: boolean; list?: boolean };

export const RESOURCES = {
  products: {
    table: 'products', module: 'inventory', title: 'Products & stock', singular: 'product',
    fields: [
      { key: 'name', label: 'Product name', kind: 'text', required: true, list: true },
      { key: 'category', label: 'Category', kind: 'text', list: true },
      { key: 'sku', label: 'SKU / code', kind: 'text', list: true },
      { key: 'price', label: 'Sale price', kind: 'number', list: true },
      { key: 'cost', label: 'Cost price', kind: 'number' },
      { key: 'stockQuantity', label: 'In stock', kind: 'number', list: true },
      { key: 'reorderLevel', label: 'Reorder level', kind: 'number' },
    ],
  },
  sales: {
    table: 'sales', module: 'inventory', title: 'Sales', singular: 'sale',
    fields: [
      { key: 'receiptNo', label: 'Receipt', kind: 'text', list: true },
      { key: 'saleDate', label: 'Date', kind: 'date', list: true },
      { key: 'customer', label: 'Customer', kind: 'text', list: true },
      { key: 'items', label: 'Items', kind: 'textarea' },
      { key: 'paymentMethod', label: 'Payment', kind: 'select', options: ['Cash', 'Mobile Money', 'Bank', 'Card'], list: true },
      { key: 'total', label: 'Total', kind: 'number', list: true },
    ],
  },
  salaryPayments: {
    table: 'salaryPayments', module: 'payroll', title: 'Salaries', singular: 'salary',
    fields: [
      { key: 'staff', label: 'Staff member', kind: 'staff', required: true, list: true },
      { key: 'month', label: 'Month (YYYY-MM)', kind: 'text', required: true, list: true },
      { key: 'basic', label: 'Basic salary', kind: 'number', list: true },
      { key: 'allowances', label: 'Allowances', kind: 'number' },
      { key: 'deductions', label: 'Deductions', kind: 'number' },
      { key: 'loanDeduction', label: 'Loan deduction', kind: 'number' },
      { key: 'netPay', label: 'Net pay', kind: 'number', list: true },
      { key: 'status', label: 'Status', kind: 'select', options: ['Pending', 'Paid'], list: true },
      { key: 'paidDate', label: 'Paid on', kind: 'date' },
    ],
  },
  staffLoans: {
    table: 'staffLoans', module: 'payroll', title: 'Loans', singular: 'loan',
    fields: [
      { key: 'staff', label: 'Staff member', kind: 'staff', required: true, list: true },
      { key: 'amount', label: 'Loan amount', kind: 'number', required: true, list: true },
      { key: 'monthlyInstallment', label: 'Monthly installment', kind: 'number', list: true },
      { key: 'balance', label: 'Balance', kind: 'number', list: true },
      { key: 'issueDate', label: 'Issued', kind: 'date', list: true },
      { key: 'status', label: 'Status', kind: 'select', options: ['Active', 'Settled'], list: true },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ],
  },
  transportRoutes: {
    table: 'transportRoutes', module: 'transport', title: 'Transport routes', singular: 'route',
    fields: [
      { key: 'routeName', label: 'Route name', kind: 'text', required: true, list: true },
      { key: 'vehicleNumber', label: 'Vehicle no.', kind: 'text', list: true },
      { key: 'driverName', label: 'Driver', kind: 'text', list: true },
      { key: 'driverPhone', label: 'Driver phone', kind: 'phone', list: true },
      { key: 'stops', label: 'Stops (one per line)', kind: 'textarea' },
      { key: 'monthlyFee', label: 'Monthly fee', kind: 'number', list: true },
      { key: 'capacity', label: 'Seats', kind: 'number', list: true },
      { key: 'riders', label: 'Riders', kind: 'number', list: true },
    ],
  },
  admissionInquiries: {
    table: 'admissionInquiries', module: 'admissions', title: 'Admission inquiries', singular: 'inquiry',
    fields: [
      { key: 'childName', label: 'Child name', kind: 'text', required: true, list: true },
      { key: 'parentName', label: 'Parent name', kind: 'text', list: true },
      { key: 'phone', label: 'Phone', kind: 'phone', list: true },
      { key: 'email', label: 'Email', kind: 'email' },
      { key: 'gradeInterested', label: 'Grade interested', kind: 'text', list: true },
      { key: 'inquiryDate', label: 'Inquiry date', kind: 'date', list: true },
      { key: 'source', label: 'Source', kind: 'select', options: ['Walk-in', 'Phone', 'Website', 'Referral', 'Social media'] },
      { key: 'status', label: 'Status', kind: 'select', options: ['New', 'Contacted', 'Visited', 'Admitted', 'Closed'], list: true },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ],
  },
  notices: {
    table: 'notices', module: 'notices', title: 'Notice board', singular: 'notice',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true, list: true },
      { key: 'body', label: 'Message', kind: 'textarea', required: true },
      { key: 'audience', label: 'Audience', kind: 'select', options: ['Everyone', 'Staff', 'Parents', 'Students'], list: true },
      { key: 'publishDate', label: 'Publish date', kind: 'date', list: true },
      { key: 'pinned', label: 'Pinned', kind: 'checkbox', list: true },
    ],
  },
  onlineClasses: {
    table: 'onlineClasses', module: 'online', title: 'Online classes', singular: 'online class',
    fields: [
      { key: 'title', label: 'Topic', kind: 'text', required: true, list: true },
      { key: 'className', label: 'Class', kind: 'text', list: true },
      { key: 'teacher', label: 'Teacher', kind: 'text', list: true },
      { key: 'platform', label: 'Platform', kind: 'select', options: ['Zoom', 'Google Meet', 'Jitsi', 'Teams'], list: true },
      { key: 'meetingLink', label: 'Meeting link', kind: 'url', required: true },
      { key: 'startsAt', label: 'Starts at', kind: 'datetime', list: true },
      { key: 'durationMinutes', label: 'Minutes', kind: 'number' },
    ],
  },
  campuses: {
    table: 'campuses', module: 'campuses', title: 'Campuses', singular: 'campus',
    fields: [
      { key: 'name', label: 'Campus name', kind: 'text', required: true, list: true },
      { key: 'address', label: 'Address', kind: 'textarea', list: true },
      { key: 'phone', label: 'Phone', kind: 'phone', list: true },
      { key: 'principal', label: 'Principal', kind: 'text', list: true },
      { key: 'mainCampus', label: 'Main campus', kind: 'checkbox', list: true },
    ],
  },
} satisfies Record<string, { table: string; module: Module; title: string; singular: string; fields: FieldDef[] }>;

export type ResourceKey = keyof typeof RESOURCES;
export const RESOURCE_KEYS = Object.keys(RESOURCES) as [ResourceKey, ...ResourceKey[]];
export type Row = { id: string } & Record<string, string | number | boolean | null>;
