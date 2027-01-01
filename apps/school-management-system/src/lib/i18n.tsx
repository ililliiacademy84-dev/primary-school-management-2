import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export const LANGUAGES = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'om', label: 'Afaan Oromoo', dir: 'ltr' },
  { code: 'am', label: 'አማርኛ', dir: 'ltr' },
  { code: 'so', label: 'Soomaali', dir: 'ltr' },
  { code: 'ti', label: 'ትግርኛ', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
] as const;
export type Lang = (typeof LANGUAGES)[number]['code'];

const en = {
  tasks: 'Tasks & Projects', groups: 'Groups', qrAttendance: 'QR Attendance', yearbook: 'Yearbook', messages: 'Messages', quizzes: 'Online Quizzes', certificates: 'Certificates', wallet: 'Parent Wallet', devices: 'Attendance Devices', biometrics: 'Face & Fingerprint', controlCenter: 'Control Center', fees: 'Fee Collection', examtools: 'Exam Tools', supervision: 'Supervision', support: 'Student Support', lessons: 'Lesson Plans & Syllabus', behaviour: 'Behaviour', meetings: 'Parent Meetings', library: 'Library', hostel: 'Hostel', frontdesk: 'Front Desk', accounts: 'Accounts', assets: 'Assets', website: 'Website', automations: 'Automations',
  admissions: 'Admission Inquiries', onlineClasses: 'Online Classes', payroll: 'Salary & Loans', inventory: 'Stock & Inventory', transport: 'Transport', campuses: 'Campuses',
  academics: 'Exams & Academics', classroom: 'Classroom & Diary', requests: 'Leave & Complaints',
  post: 'Post', profile: 'My profile', noAccess: 'You do not have access to this page', excel: 'Excel', pdf: 'PDF', 
  dashboard: 'Dashboard', students: 'Students', classes: 'Classes & Levels', staff: 'Teachers & Staff', attendance: 'Attendance',
  health: 'Health', playground: 'Playground', finance: 'Fees & Expenses', documents: 'ID Cards & Certificates', emis: 'EMIS',
  reports: 'Reports', notifications: 'Notifications', admin: 'Users & Settings', portal: 'My Portal', mainNav: 'Main navigation',
  search: 'Search', searchStudent: 'Search student…', save: 'Save', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', add: 'Add',
  close: 'Close', print: 'Print', export: 'Export', logout: 'Log out', signIn: 'Sign in', loading: 'Loading…', noData: 'Nothing here yet',
  saved: 'Saved', moreInfo: 'More info', filters: 'Filters', all: 'All', status: 'Status', actions: 'Actions', name: 'Name',
  gender: 'Gender', male: 'Male', female: 'Female', class: 'Class', grade: 'Grade', level: 'Level', year: 'Academic year', from: 'From', to: 'To',
  totalStudents: 'Total Students', totalTeachers: 'Teachers', classrooms: 'Classrooms', levels: 'Educational Levels', attendanceToday: 'Attendance Today',
  healthCases: 'Open Health Cases', playgroundActivities: 'Playground Activities', duesAmount: 'Dues Amount', unpaidInvoices: 'Unpaid Invoices',
  incomeToday: 'Income Today', incomeMonth: 'Income This Month', incomeYear: 'Income This Year', expenseToday: 'Expense Today',
  expenseMonth: 'Expense This Month', expenseYear: 'Expense This Year', profitToday: 'Profit Today', profitMonth: 'Profit This Month',
  profitYear: 'Profit This Year', currentSession: 'Current Session', registerStudent: 'Register student', present: 'Present', absent: 'Absent',
  late: 'Late', excused: 'Excused', saveAttendance: 'Save attendance', welcomeTagline: 'Sign in to start your session',
  welcomeNote: 'Staff, parents and students use the same sign-in', pendingTitle: 'Your account is waiting for access',
  pendingBody: 'Your email is not yet linked to a staff, parent or student record. Ask the school office to add it.',
  required: 'This field is required', invalidEmail: 'Enter a valid email', language: 'Language', adminDashboard: 'Admin Dashboard',
  enrollmentTrend: 'Monthly enrollment', genderSplit: 'Boys / girls', byGrade: 'Students by grade', attendanceTrend: 'Attendance trend',
  incomeVsExpense: 'Income & expense', healthOverview: 'Health monitoring', markAllRead: 'Mark all read', noticeBoard: 'Notice board',
};
type Dict = Record<keyof typeof en, string>;

const om: Partial<Dict> = {
  academics: 'Qormaata fi Barnoota', classroom: 'Daree fi Hojii Manaa', requests: 'Boqonnaa fi Komii',
  post: 'Maxxansi', profile: 'Piroofaayilii koo', noAccess: 'Fuula kana argachuuf hayyama hin qabdu', 
  dashboard: 'Gabatee', students: 'Barattoota', classes: 'Daree fi Sadarkaa', staff: 'Barsiisotaa fi Hojjettoota', attendance: 'Argamuu',
  health: 'Fayyaa', playground: 'Dirree Taphaa', finance: 'Kaffaltii fi Baasii', documents: 'Waraqaa Eenyummaa fi Ragaa', reports: 'Gabaasa',
  notifications: 'Beeksisa', admin: 'Fayyadamtoota fi Qindaa’ina', portal: 'Poortaala Koo', mainNav: 'Qajeelfama ijoo', search: 'Barbaadi',
  searchStudent: 'Barataa barbaadi…', save: 'Olkaa’i', cancel: 'Dhiisi', delete: 'Haqi', edit: 'Gulaali', add: 'Dabali', close: 'Cufi',
  print: 'Maxxansi', export: 'Ergi', logout: 'Ba’i', signIn: 'Seeni', loading: 'Fe’aa jira…', noData: 'Ammaaf homaa hin jiru', saved: 'Olkaa’ameera',
  moreInfo: 'Odeeffannoo dabalataa', filters: 'Calalii', all: 'Hunda', status: 'Haala', actions: 'Gochaalee', name: 'Maqaa', gender: 'Saala',
  male: 'Dhiira', female: 'Dubartii', class: 'Daree', grade: 'Kutaa', level: 'Sadarkaa', year: 'Bara barnootaa', from: 'Irraa', to: 'Hanga',
  totalStudents: 'Waliigala Barattootaa', totalTeachers: 'Barsiisota', classrooms: 'Daree', levels: 'Sadarkaa Barnootaa', attendanceToday: 'Argamuu Har’aa',
  healthCases: 'Dhimmoota Fayyaa Banaa', playgroundActivities: 'Sochii Dirree Taphaa', duesAmount: 'Idaa Hafe', unpaidInvoices: 'Nagahee Hin Kaffalamne',
  incomeToday: 'Galii Har’aa', incomeMonth: 'Galii Ji’a Kanaa', incomeYear: 'Galii Bara Kanaa', expenseToday: 'Baasii Har’aa', expenseMonth: 'Baasii Ji’a Kanaa',
  expenseYear: 'Baasii Bara Kanaa', profitToday: 'Bu’aa Har’aa', profitMonth: 'Bu’aa Ji’a Kanaa', profitYear: 'Bu’aa Bara Kanaa', currentSession: 'Bara Ammaa',
  registerStudent: 'Barataa galmeessi', present: 'Jira', absent: 'Hin jiru', late: 'Barfate', excused: 'Hayyamame', saveAttendance: 'Argamuu olkaa’i',
  welcomeTagline: 'Seensa jalqabuuf seeni', welcomeNote: 'Hojjettoonni, maatiin fi barattoonni seensa tokko fayyadamu',
  pendingTitle: 'Herregni kee hayyama eegaa jira', pendingBody: 'Imeeliin kee ammallee galmee hojjetaa, maatii ykn barataa wajjin hin walqabanne. Waajjira mana barumsaa gaafadhu.',
  required: 'Kun barbaachisaadha', invalidEmail: 'Imeelii sirrii galchi', language: 'Afaan', adminDashboard: 'Gabatee Bulchiinsaa',
  enrollmentTrend: 'Galmee ji’aa', genderSplit: 'Dhiira / dubartii', byGrade: 'Barattoota kutaan', attendanceTrend: 'Adeemsa argamuu',
  incomeVsExpense: 'Galii fi baasii', healthOverview: 'Hordoffii fayyaa', markAllRead: 'Hunda akka dubbifametti mallatteessi', noticeBoard: 'Gabatee beeksisaa',
};

const am: Partial<Dict> = {
  academics: 'ፈተና እና ትምህርት', classroom: 'ክፍል እና የቤት ስራ', requests: 'ፈቃድ እና ቅሬታ',
  post: 'ለጥፍ', profile: 'የእኔ መገለጫ', noAccess: 'ይህን ገጽ ለማየት ፈቃድ የለዎትም', 
  dashboard: 'ዳሽቦርድ', students: 'ተማሪዎች', classes: 'ክፍሎች እና ደረጃዎች', staff: 'መምህራን እና ሰራተኞች', attendance: 'ክትትል',
  health: 'ጤና', playground: 'መጫወቻ ሜዳ', finance: 'ክፍያ እና ወጪ', documents: 'መታወቂያ እና ሰርተፊኬት', reports: 'ሪፖርቶች', notifications: 'ማሳወቂያዎች',
  admin: 'ተጠቃሚዎች እና ቅንብሮች', portal: 'የእኔ ፖርታል', mainNav: 'ዋና ማውጫ', search: 'ፈልግ', searchStudent: 'ተማሪ ፈልግ…', save: 'አስቀምጥ',
  cancel: 'ሰርዝ', delete: 'አጥፋ', edit: 'አስተካክል', add: 'ጨምር', close: 'ዝጋ', print: 'አትም', export: 'ላክ', logout: 'ውጣ', signIn: 'ግባ',
  loading: 'በመጫን ላይ…', noData: 'እስካሁን ምንም የለም', saved: 'ተቀምጧል', moreInfo: 'ተጨማሪ መረጃ', filters: 'ማጣሪያዎች', all: 'ሁሉም', status: 'ሁኔታ',
  actions: 'ተግባራት', name: 'ስም', gender: 'ጾታ', male: 'ወንድ', female: 'ሴት', class: 'ክፍል', grade: 'ክፍል ደረጃ', level: 'ደረጃ', year: 'የትምህርት ዘመን',
  from: 'ከ', to: 'እስከ', totalStudents: 'ጠቅላላ ተማሪዎች', totalTeachers: 'መምህራን', classrooms: 'የመማሪያ ክፍሎች', levels: 'የትምህርት ደረጃዎች',
  attendanceToday: 'የዛሬ ክትትል', healthCases: 'ክፍት የጤና ጉዳዮች', playgroundActivities: 'የመጫወቻ እንቅስቃሴዎች', duesAmount: 'ያልተከፈለ መጠን',
  unpaidInvoices: 'ያልተከፈሉ ደረሰኞች', incomeToday: 'የዛሬ ገቢ', incomeMonth: 'የዚህ ወር ገቢ', incomeYear: 'የዚህ ዓመት ገቢ', expenseToday: 'የዛሬ ወጪ',
  expenseMonth: 'የዚህ ወር ወጪ', expenseYear: 'የዚህ ዓመት ወጪ', profitToday: 'የዛሬ ትርፍ', profitMonth: 'የዚህ ወር ትርፍ', profitYear: 'የዚህ ዓመት ትርፍ',
  currentSession: 'የአሁኑ ዘመን', registerStudent: 'ተማሪ መዝግብ', present: 'ተገኝቷል', absent: 'ቀርቷል', late: 'ዘግይቷል', excused: 'በፈቃድ',
  saveAttendance: 'ክትትል አስቀምጥ', welcomeTagline: 'ለመጀመር ይግቡ', welcomeNote: 'ሰራተኞች፣ ወላጆች እና ተማሪዎች አንድ አይነት መግቢያ ይጠቀማሉ',
  pendingTitle: 'መለያዎ ፈቃድ እየጠበቀ ነው', pendingBody: 'ኢሜይልዎ ገና ከሰራተኛ፣ ወላጅ ወይም ተማሪ መዝገብ ጋር አልተገናኘም። የትምህርት ቤቱን ቢሮ ይጠይቁ።',
  required: 'ይህ መስክ ያስፈልጋል', invalidEmail: 'ትክክለኛ ኢሜይል ያስገቡ', language: 'ቋንቋ', adminDashboard: 'የአስተዳዳሪ ዳሽቦርድ',
  enrollmentTrend: 'ወርሃዊ ምዝገባ', genderSplit: 'ወንድ / ሴት', byGrade: 'ተማሪዎች በክፍል', attendanceTrend: 'የክትትል አዝማሚያ',
  incomeVsExpense: 'ገቢ እና ወጪ', healthOverview: 'የጤና ክትትል', markAllRead: 'ሁሉንም እንደተነበበ ምልክት አድርግ', noticeBoard: 'የማስታወቂያ ሰሌዳ',
};

const so: Partial<Dict> = {
  academics: 'Imtixaanaad iyo Waxbarasho', classroom: 'Fasalka iyo Shaqada Guriga', requests: 'Fasax iyo Cabasho',
  post: 'Dhig', profile: 'Astaantayda', noAccess: 'Ma lihid fasax boggan', 
  dashboard: 'Dashboard', students: 'Ardayda', classes: 'Fasallada & Heerarka', staff: 'Macallimiinta & Shaqaalaha', attendance: 'Joogitaanka',
  health: 'Caafimaadka', playground: 'Garoonka Ciyaarta', finance: 'Lacagaha & Kharashka', documents: 'Kaararka & Shahaadooyinka', reports: 'Warbixinnada',
  notifications: 'Ogeysiisyada', admin: 'Isticmaalayaasha & Dejinta', portal: 'Bogga Waalidka', mainNav: 'Hagaha guud', search: 'Raadi',
  searchStudent: 'Raadi arday…', save: 'Kaydi', cancel: 'Jooji', delete: 'Tirtir', edit: 'Wax ka beddel', add: 'Ku dar', close: 'Xir', print: 'Daabac',
  export: 'Dhoofi', logout: 'Ka bax', signIn: 'Gal', loading: 'Waa la soo raraa…', noData: 'Weli waxba ma jiraan', saved: 'Waa la kaydiyey',
  moreInfo: 'Faahfaahin', filters: 'Shaandhee', all: 'Dhammaan', status: 'Xaalad', actions: 'Ficillo', name: 'Magac', gender: 'Jinsi', male: 'Lab',
  female: 'Dhedig', class: 'Fasal', grade: 'Heer', level: 'Marxalad', year: 'Sanad dugsiyeed', from: 'Laga bilaabo', to: 'Ilaa',
  totalStudents: 'Wadarta Ardayda', totalTeachers: 'Macallimiin', classrooms: 'Fasallo', levels: 'Heerarka Waxbarashada', attendanceToday: 'Joogitaanka Maanta',
  healthCases: 'Kiisaska Caafimaad ee Furan', playgroundActivities: 'Hawlaha Garoonka', duesAmount: 'Lacagta Lagu Leeyahay', unpaidInvoices: 'Biilasha aan la Bixin',
  incomeToday: 'Dakhliga Maanta', incomeMonth: 'Dakhliga Bishan', incomeYear: 'Dakhliga Sanadkan', expenseToday: 'Kharashka Maanta', expenseMonth: 'Kharashka Bishan',
  expenseYear: 'Kharashka Sanadkan', profitToday: 'Faa’iidada Maanta', profitMonth: 'Faa’iidada Bishan', profitYear: 'Faa’iidada Sanadkan',
  currentSession: 'Sanadka Hadda', registerStudent: 'Diiwaangeli arday', present: 'Jooga', absent: 'Maqan', late: 'Daahay', excused: 'Fasax',
  saveAttendance: 'Kaydi joogitaanka', welcomeTagline: 'Gal si aad u bilowdo', welcomeNote: 'Shaqaalaha, waalidiinta iyo ardayda waxay isticmaalaan isla galitaanka',
  pendingTitle: 'Akoonkaagu wuxuu sugayaa ogolaansho', pendingBody: 'Iimaylkaaga weli laguma xirin diiwaan shaqaale, waalid ama arday. Weydii xafiiska dugsiga.',
  required: 'Goobtan waa loo baahan yahay', invalidEmail: 'Geli iimayl sax ah', language: 'Luqadda', adminDashboard: 'Dashboard-ka Maamulka',
  enrollmentTrend: 'Diiwaangelinta bishii', genderSplit: 'Wiilal / gabdho', byGrade: 'Ardayda heer ahaan', attendanceTrend: 'Isbeddelka joogitaanka',
  incomeVsExpense: 'Dakhli & kharash', healthOverview: 'La socodka caafimaadka', markAllRead: 'Dhammaan calaamadee la akhriyey', noticeBoard: 'Looxa ogeysiiska',
};

const ti: Partial<Dict> = {
  academics: 'ፈተናን ትምህርትን', classroom: 'ክፍልን ዕዮ ገዛን', requests: 'ፍቓድን ጥርዓንን',
  post: 'ልጠፍ', profile: 'መግለጺ ናተይ', noAccess: 'ነዚ ገጽ ንምርኣይ ፍቓድ የብልካን', 
  dashboard: 'ዳሽቦርድ', students: 'ተመሃሮ', classes: 'ክፍልታትን ደረጃታትን', staff: 'መምህራንን ሰራሕተኛታትን', attendance: 'ምህላው',
  health: 'ጥዕና', playground: 'ሜዳ ጸወታ', finance: 'ክፍሊትን ወጻኢን', documents: 'መንነትን ሰርቲፊኬትን', reports: 'ጸብጻባት', notifications: 'መፍለጢታት',
  admin: 'ተጠቀምትን ቅጥዒታትን', portal: 'ናተይ ፖርታል', mainNav: 'ቀንዲ መምርሒ', search: 'ድለ', searchStudent: 'ተማሃራይ ድለ…', save: 'ዓቅብ',
  cancel: 'ሰርዝ', delete: 'ደምስስ', edit: 'ኣመዓራሪ', add: 'ወስኽ', close: 'ዕጸው', print: 'ሕተም', export: 'ስደድ', logout: 'ውጻእ', signIn: 'እቶ',
  loading: 'ይጽዕን ኣሎ…', noData: 'ክሳብ ሕጂ ዋላ ሓንቲ የለን', saved: 'ተዓቂቡ', moreInfo: 'ተወሳኺ ሓበሬታ', filters: 'መጻረዪታት', all: 'ኩሉ', status: 'ኩነታት',
  actions: 'ተግባራት', name: 'ስም', gender: 'ጾታ', male: 'ተባዕታይ', female: 'ኣንስተይቲ', class: 'ክፍሊ', grade: 'ደረጃ ክፍሊ', level: 'ደረጃ',
  year: 'ዓመተ ትምህርቲ', from: 'ካብ', to: 'ክሳብ', totalStudents: 'ጠቕላላ ተመሃሮ', totalTeachers: 'መምህራን', classrooms: 'መማሃሪ ክፍልታት',
  levels: 'ደረጃታት ትምህርቲ', attendanceToday: 'ናይ ሎሚ ምህላው', healthCases: 'ክፉታት ጉዳያት ጥዕና', playgroundActivities: 'ንጥፈታት ሜዳ ጸወታ',
  duesAmount: 'ዘይተኸፍለ መጠን', unpaidInvoices: 'ዘይተኸፍሉ ቅብሊታት', incomeToday: 'ናይ ሎሚ እቶት', incomeMonth: 'ናይዚ ወርሒ እቶት', incomeYear: 'ናይዚ ዓመት እቶት',
  expenseToday: 'ናይ ሎሚ ወጻኢ', expenseMonth: 'ናይዚ ወርሒ ወጻኢ', expenseYear: 'ናይዚ ዓመት ወጻኢ', profitToday: 'ናይ ሎሚ መኽሰብ', profitMonth: 'ናይዚ ወርሒ መኽሰብ',
  profitYear: 'ናይዚ ዓመት መኽሰብ', currentSession: 'ህሉው ዓመት', registerStudent: 'ተማሃራይ መዝግብ', present: 'ኣሎ', absent: 'የለን', late: 'ደንጉዩ',
  excused: 'ብፍቓድ', saveAttendance: 'ምህላው ዓቅብ', welcomeTagline: 'ንምጅማር እቶ', welcomeNote: 'ሰራሕተኛታት፣ ወለዲን ተመሃሮን ሓደ መእተዊ ይጥቀሙ',
  pendingTitle: 'ሕሳብካ ፍቓድ ይጽበ ኣሎ', pendingBody: 'ኢሜይልካ ገና ምስ መዝገብ ሰራሕተኛ፣ ወላዲ ወይ ተማሃራይ ኣይተኣሳሰረን። ንቤት ጽሕፈት ቤት ትምህርቲ ሕተት።',
  required: 'እዚ ኣድላዪ እዩ', invalidEmail: 'ቅኑዕ ኢሜይል ኣእቱ', language: 'ቋንቋ', adminDashboard: 'ዳሽቦርድ ምምሕዳር',
  enrollmentTrend: 'ወርሓዊ ምዝገባ', genderSplit: 'ተባዕትዮ / ኣንስቲ', byGrade: 'ተመሃሮ ብክፍሊ', attendanceTrend: 'ኣዝማሚያ ምህላው',
  incomeVsExpense: 'እቶትን ወጻኢን', healthOverview: 'ክትትል ጥዕና', markAllRead: 'ኩሉ ከም ዝተንበበ ምልክት ግበር', noticeBoard: 'ሰሌዳ መፍለጢ',
};

const ar: Partial<Dict> = {
  academics: 'الامتحانات والأكاديميات', classroom: 'الفصل والواجبات', requests: 'الإجازات والشكاوى',
  post: 'نشر', profile: 'ملفي الشخصي', noAccess: 'ليس لديك صلاحية لهذه الصفحة', 
  dashboard: 'لوحة التحكم', students: 'الطلاب', classes: 'الفصول والمراحل', staff: 'المعلمون والموظفون', attendance: 'الحضور',
  health: 'الصحة', playground: 'الملعب', finance: 'الرسوم والمصروفات', documents: 'البطاقات والشهادات', emis: 'نظام EMIS', reports: 'التقارير',
  notifications: 'الإشعارات', admin: 'المستخدمون والإعدادات', portal: 'بوابتي', mainNav: 'القائمة الرئيسية', search: 'بحث', searchStudent: 'ابحث عن طالب…',
  save: 'حفظ', cancel: 'إلغاء', delete: 'حذف', edit: 'تعديل', add: 'إضافة', close: 'إغلاق', print: 'طباعة', export: 'تصدير', logout: 'تسجيل الخروج',
  signIn: 'تسجيل الدخول', loading: 'جارٍ التحميل…', noData: 'لا توجد بيانات بعد', saved: 'تم الحفظ', moreInfo: 'المزيد', filters: 'عوامل التصفية',
  all: 'الكل', status: 'الحالة', actions: 'الإجراءات', name: 'الاسم', gender: 'الجنس', male: 'ذكر', female: 'أنثى', class: 'الفصل', grade: 'الصف',
  level: 'المرحلة', year: 'العام الدراسي', from: 'من', to: 'إلى', totalStudents: 'إجمالي الطلاب', totalTeachers: 'المعلمون', classrooms: 'الفصول',
  levels: 'المراحل التعليمية', attendanceToday: 'حضور اليوم', healthCases: 'حالات صحية مفتوحة', playgroundActivities: 'أنشطة الملعب',
  duesAmount: 'المبالغ المستحقة', unpaidInvoices: 'فواتير غير مدفوعة', incomeToday: 'دخل اليوم', incomeMonth: 'دخل هذا الشهر', incomeYear: 'دخل هذا العام',
  expenseToday: 'مصروفات اليوم', expenseMonth: 'مصروفات هذا الشهر', expenseYear: 'مصروفات هذا العام', profitToday: 'ربح اليوم', profitMonth: 'ربح هذا الشهر',
  profitYear: 'ربح هذا العام', currentSession: 'العام الحالي', registerStudent: 'تسجيل طالب', present: 'حاضر', absent: 'غائب', late: 'متأخر',
  excused: 'بعذر', saveAttendance: 'حفظ الحضور', welcomeTagline: 'سجّل الدخول لبدء جلستك', welcomeNote: 'يستخدم الموظفون وأولياء الأمور والطلاب نفس تسجيل الدخول',
  pendingTitle: 'حسابك بانتظار الصلاحية', pendingBody: 'بريدك الإلكتروني غير مرتبط بعد بسجل موظف أو ولي أمر أو طالب. اطلب من إدارة المدرسة إضافته.',
  required: 'هذا الحقل مطلوب', invalidEmail: 'أدخل بريدًا إلكترونيًا صحيحًا', language: 'اللغة', adminDashboard: 'لوحة الإدارة',
  enrollmentTrend: 'التسجيل الشهري', genderSplit: 'بنين / بنات', byGrade: 'الطلاب حسب الصف', attendanceTrend: 'اتجاه الحضور',
  incomeVsExpense: 'الدخل والمصروفات', healthOverview: 'المتابعة الصحية', markAllRead: 'تعليم الكل كمقروء', noticeBoard: 'لوحة الإعلانات',
};

const DICTS: Record<Lang, Partial<Dict>> = { en, om, am, so, ti, ar };
export type TKey = keyof typeof en;

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: TKey) => string; dir: 'ltr' | 'rtl' };
const I18nContext = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: k => en[k], dir: 'ltr' });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => {
    const saved = localStorage.getItem('school-lang') as Lang | null;
    if (saved && saved in DICTS) setLangState(saved);
  }, []);
  const dir = LANGUAGES.find(l => l.code === lang)?.dir ?? 'ltr';
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem('school-lang', l);
    setLangState(l);
  }, []);
  const t = useCallback((k: TKey) => DICTS[lang][k] ?? en[k], [lang]);
  return <I18nContext.Provider value={{ lang, setLang, t, dir }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
