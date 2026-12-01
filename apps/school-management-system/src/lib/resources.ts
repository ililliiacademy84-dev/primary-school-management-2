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
  messageLogs: {
    table: 'messageLogs', module: 'messages', title: 'Message history', singular: 'message',
    fields: [
      { key: 'subject', label: 'Subject', kind: 'text', list: true },
      { key: 'channel', label: 'Channel', kind: 'select', options: ['SMS', 'WhatsApp', 'Telegram', 'Email', 'App notification'], list: true },
      { key: 'audience', label: 'Audience', kind: 'select', options: ['Parents', 'Students', 'Staff', 'Fee defaulters', 'Admission inquiries', 'Specific numbers'], list: true },
      { key: 'recipientCount', label: 'Recipients', kind: 'number', list: true },
      { key: 'recipients', label: 'Recipient list', kind: 'textarea' },
      { key: 'message', label: 'Message', kind: 'textarea', required: true },
      { key: 'status', label: 'Status', kind: 'select', options: ['Queued', 'Sent', 'Failed'], list: true },
      { key: 'sentAt', label: 'Sent at', kind: 'datetime', list: true },
      { key: 'sentBy', label: 'Sent by', kind: 'text' },
    ],
  },
  messageTemplates: {
    table: 'messageTemplates', module: 'messages', title: 'Message templates', singular: 'template',
    fields: [
      { key: 'name', label: 'Template name', kind: 'text', required: true, list: true },
      { key: 'category', label: 'Category', kind: 'select', options: ['Fees', 'Attendance', 'Exams', 'Diary', 'Birthday', 'General'], list: true },
      { key: 'body', label: 'Message ({name}, {amount}, {date}, {school} are filled in)', kind: 'textarea', required: true, list: true },
    ],
  },
  certificateTemplates: {
    table: 'certificateTemplates', module: 'documents', title: 'Certificate templates', singular: 'template',
    fields: [
      { key: 'name', label: 'Template name', kind: 'text', required: true, list: true },
      { key: 'for', label: 'For', kind: 'select', options: ['Student', 'Staff'], list: true },
      { key: 'heading', label: 'Heading', kind: 'text', required: true, list: true },
      { key: 'body', label: 'Body ({name}, {class}, {date}, {school})', kind: 'textarea', required: true },
      { key: 'signatory', label: 'Signatory', kind: 'text', list: true },
    ],
  },
  walletTransactions: {
    table: 'walletTransactions', module: 'finance', title: 'Parent wallet & family credit', singular: 'transaction',
    fields: [
      { key: 'family', label: 'Family / parent', kind: 'text', required: true, list: true },
      { key: 'student', label: 'Student', kind: 'text', list: true },
      { key: 'type', label: 'Type', kind: 'select', options: ['Credit', 'Debit'], required: true, list: true },
      { key: 'amount', label: 'Amount', kind: 'number', required: true, list: true },
      { key: 'method', label: 'Method', kind: 'select', options: ['Cash', 'Mobile Money', 'Bank', 'Fee settlement'], list: true },
      { key: 'transactionDate', label: 'Date', kind: 'date', list: true },
      { key: 'note', label: 'Note', kind: 'textarea' },
    ],
  },
  attendanceDevices: {
    table: 'attendanceDevices', module: 'attendance', title: 'Biometric & barcode devices', singular: 'device',
    fields: [
      { key: 'deviceName', label: 'Device name', kind: 'text', required: true, list: true },
      { key: 'deviceType', label: 'Type', kind: 'select', options: ['Biometric', 'Barcode scanner', 'RFID', 'Face recognition'], list: true },
      { key: 'serialNumber', label: 'Serial no.', kind: 'text', list: true },
      { key: 'location', label: 'Location', kind: 'text', list: true },
      { key: 'ipAddress', label: 'IP address', kind: 'text' },
      { key: 'status', label: 'Status', kind: 'select', options: ['Online', 'Offline', 'Maintenance'], list: true },
      { key: 'lastSync', label: 'Last sync', kind: 'datetime', list: true },
    ],
  },
  websiteContent: {
    table: 'websiteContent', module: 'admin', title: 'Website content', singular: 'item',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true, list: true },
      { key: 'section', label: 'Section', kind: 'select', options: ['General', 'Gallery', 'Classes to show', 'About', 'Contact'], list: true },
      { key: 'content', label: 'Content', kind: 'textarea' },
      { key: 'imageUrl', label: 'Image URL', kind: 'url', list: true },
      { key: 'visible', label: 'Show on website', kind: 'checkbox', list: true },
    ],
  },
  automationTasks: {
    table: 'automationTasks', module: 'admin', title: 'Automation settings', singular: 'automation',
    fields: [
      { key: 'taskName', label: 'Task', kind: 'text', required: true, list: true },
      { key: 'taskType', label: 'Type', kind: 'select', options: ['Auto fee generation', 'Auto salary generation', 'Fee defaulter reminder', 'Birthday wishes', 'Absence alert', 'Other'], list: true },
      { key: 'frequency', label: 'Frequency', kind: 'select', options: ['Daily', 'Weekly', 'Monthly'], list: true },
      { key: 'dayOfMonth', label: 'Day of month', kind: 'number', list: true },
      { key: 'enabled', label: 'Enabled', kind: 'checkbox', list: true },
      { key: 'lastRun', label: 'Last run', kind: 'datetime', list: true },
      { key: 'notes', label: 'Notes', kind: 'textarea' },
    ],
  },
  publicMessages: {
    table: 'publicMessages', module: 'messages', title: 'Public messages', singular: 'message',
    fields: [
      { key: 'senderName', label: 'From', kind: 'text', required: true, list: true },
      { key: 'email', label: 'Email', kind: 'email', list: true },
      { key: 'phone', label: 'Phone', kind: 'phone', list: true },
      { key: 'subject', label: 'Subject', kind: 'text', list: true },
      { key: 'message', label: 'Message', kind: 'textarea', required: true },
      { key: 'status', label: 'Status', kind: 'select', options: ['New', 'Replied', 'Closed'], list: true },
      { key: 'receivedOn', label: 'Received', kind: 'date', list: true },
    ],
  },
  quizzes: {
    table: 'quizzes', module: 'academics', title: 'Quizzes', singular: 'quiz',
    fields: [
      { key: 'title', label: 'Quiz title', kind: 'text', required: true, list: true },
      { key: 'className', label: 'Class', kind: 'text', list: true },
      { key: 'subject', label: 'Subject', kind: 'text', list: true },
      { key: 'durationMinutes', label: 'Time limit (minutes)', kind: 'number', list: true },
      { key: 'questions', label: 'Questions — one per line: Question | option A | option B | option C | option D | correct letter', kind: 'textarea', required: true },
      { key: 'status', label: 'Status', kind: 'select', options: ['Draft', 'Published', 'Closed'], list: true },
    ],
  },
} satisfies Record<string, { table: string; module: Module; title: string; singular: string; fields: FieldDef[] }>;

export type ResourceKey = keyof typeof RESOURCES;
export const RESOURCE_KEYS = Object.keys(RESOURCES) as [ResourceKey, ...ResourceKey[]];
export type Row = { id: string } & Record<string, string | number | boolean | null>;
