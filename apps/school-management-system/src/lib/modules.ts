import { BookOpen, BedDouble, ShieldAlert, Handshake, DoorOpen, NotebookPen, Boxes, Landmark, type LucideIcon } from 'lucide-react';
import type { Module } from './roles';
import type { ResourceKey } from './resources';

export type Group = { title: string; subtitle: string; icon: LucideIcon; module: Module; tabs: ResourceKey[] };

export const GROUPS = {
  library: { title: 'Library', subtitle: 'Books, copies, issue & return desk, overdue fines', icon: BookOpen, module: 'library', tabs: ['libraryBooks', 'libraryIssues'] },
  hostel: { title: 'Hostel', subtitle: 'Rooms, beds, residents, roll call and out-passes', icon: BedDouble, module: 'hostel', tabs: ['hostelRooms', 'hostelResidents'] },
  behaviour: { title: 'Behaviour & discipline', subtitle: 'Positive and negative incidents, points and actions taken', icon: ShieldAlert, module: 'behaviour', tabs: ['behaviourIncidents'] },
  meetings: { title: 'Parent-teacher meetings', subtitle: 'Requests, schedule, meeting records and history', icon: Handshake, module: 'meetings', tabs: ['parentMeetings'] },
  frontdesk: { title: 'Front desk', subtitle: 'Visitor book, postal receive/dispatch and phone call log', icon: DoorOpen, module: 'frontdesk', tabs: ['visitorLogs', 'postalRecords', 'phoneCallLogs'] },
  lessons: { title: 'Lesson plans & syllabus', subtitle: 'Plans with approval, syllabus topics, SLOs and coverage', icon: NotebookPen, module: 'lessons', tabs: ['lessonPlans', 'syllabusTopics'] },
  assets: { title: 'Assets', subtitle: 'School property, equipment, allocation and maintenance', icon: Boxes, module: 'assets', tabs: ['schoolAssets'] },
  accounts: { title: 'Accounts', subtitle: 'Bank & cash accounts, journal vouchers, ledger and trial balance', icon: Landmark, module: 'accounts', tabs: ['bankAccounts', 'journalEntries'] },
} satisfies Record<string, Group>;

export type GroupKey = keyof typeof GROUPS;
export const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];
