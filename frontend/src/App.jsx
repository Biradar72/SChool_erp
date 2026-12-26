import React, { useEffect, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  Bot,
  Brain,
  Bus,
  Calculator,
  Calendar,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  FolderCheck,
  GraduationCap,
  LayoutDashboard,
  Library,
  LogOut,
  MessageSquare,
  Newspaper,
  PenTool,
  PlayCircle,
  Settings,
  ShieldCheck,
  Smile,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { api } from './api.js'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import TodayScreen from './pages/TodayScreen.jsx'
import TeacherToday from './pages/TeacherToday.jsx'
import Diary from './pages/Diary.jsx'
import AbacusAcademy from './pages/AbacusAcademy.jsx'
import VedicMaths from './pages/VedicMaths.jsx'
import BrainGym from './pages/BrainGym.jsx'
import DailyNews from './pages/DailyNews.jsx'
import ReadingWriting from './pages/ReadingWriting.jsx'
import CartoonTeacher from './pages/CartoonTeacher.jsx'
import DailyScheduler from './pages/DailyScheduler.jsx'
import Championship from './pages/Championship.jsx'
import ContentHub from './pages/ContentHub.jsx'
import PrivacyCenter from './pages/PrivacyCenter.jsx'
import Academy from './pages/Academy.jsx'
import ManageLearning from './pages/ManageLearning.jsx'
import {
  TimetablePage, AttendancePage, HomeworkPage, MarksPage,
  FeesPage, StudentsPage, StaffPage, CommunicationPage, AuditPage,
} from './pages/ErpPages.jsx'
import { TransportPage, LibraryPage, ReportsPage } from './pages/ExtrasPages.jsx'
import AiSuite from './pages/AiSuite.jsx'
import RootAdminPage from './pages/RootAdminPage.jsx'
import RootDashboard from './pages/RootDashboard.jsx'
import StaffManagementPage from './pages/StaffManagementPage.jsx'
import TimetableManagementPage from './pages/TimetableManagementPage.jsx'
import ClassTimetableView from './pages/ClassTimetableView.jsx'
import SchoolCalendarActions from './pages/SchoolCalendarActions.jsx'
import AttendanceManagementPage from './pages/AttendanceManagementPage.jsx'
import StudentManagementPage from './pages/StudentManagementPage.jsx'
import TeacherPortalPage from './pages/TeacherPortalPage.jsx'
import StudentMyQuizzesPage from './pages/StudentMyQuizzesPage.jsx'
import { ChildMySubjectsView, ChildMyProgressView } from './pages/ChildLearningViews.jsx'
import PublicWebsite from './pages/PublicWebsite.jsx'
import WebsiteManagementPage from './pages/WebsiteManagementPage.jsx'
import ToppersManagementPage, { InternalToppersView } from './pages/ToppersManagementPage.jsx'
import NotificationBar from './components/NotificationBar.jsx'

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [page, setPage] = useState('dashboard')
  const [activeChildId, setActiveChildId] = useState(null)
  const [navPrefill, setNavPrefill] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [adminMenuOpen, setAdminMenuOpen] = useState(true)
  const [staffMenuOpen, setStaffMenuOpen] = useState(false)
  const [timetableMenuOpen, setTimetableMenuOpen] = useState(false)
  const [attMenuOpen, setAttMenuOpen] = useState(false)
  const [stuMenuOpen, setStuMenuOpen] = useState(false)
  const [childMode, setChildMode] = useState(false)
  const [showLogin, setShowLogin] = useState(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      return window.location.pathname === '/login' || sp.has('invite')
    } catch { return false }
  })
  const [webMenuOpen, setWebMenuOpen] = useState(false)
  const [topMenuOpen, setTopMenuOpen] = useState(false)
  const [tpOpenGroup, setTpOpenGroup] = useState('Dashboard')

  const TOPPERS_SUBMENU = [
    { id: 'top-dashboard', label: 'Toppers Dashboard' },
    { id: 'top-overall', label: 'Overall School Toppers' },
    { id: 'top-standard', label: 'Standard-wise Toppers' },
    { id: 'top-division', label: 'Division-wise Toppers' },
    { id: 'top-subject', label: 'Subject-wise Toppers' },
    { id: 'top-exam', label: 'Examination-wise Toppers' },
    { id: 'top-year', label: 'Academic Year-wise Toppers' },
    { id: 'top-merit', label: 'Merit List' },
    { id: 'top-achievements', label: 'Student Achievements' },
    { id: 'top-review', label: 'Review & Verification' },
    { id: 'top-publish', label: 'Public Website Publication' },
    { id: 'top-published', label: 'Published Toppers' },
    { id: 'top-archived', label: 'Archived Toppers' },
    { id: 'top-reports', label: 'Toppers Reports' },
    { id: 'top-settings', label: 'Toppers Settings' },
  ]
  const TOPPERS_SUBMENU_IDS = new Set(TOPPERS_SUBMENU.map((x) => x.id))

  const WEBSITE_SUBMENU = [
    { id: 'web-dashboard', label: 'Website Dashboard' },
    { id: 'web-banners', label: 'Banner Management' },
    { id: 'web-info', label: 'School Info & About' },
    { id: 'web-announcements', label: 'Public Announcements' },
    { id: 'web-enquiries', label: 'Admission Enquiries' },
    { id: 'web-gallery', label: 'School Gallery' },
    { id: 'web-contact', label: 'Contact & SEO Settings' },
    { id: 'web-preview', label: 'Website Preview' },
  ]
  const WEBSITE_SUBMENU_IDS = new Set(WEBSITE_SUBMENU.map((x) => x.id))

  const TEACHER_SIDEBAR_GROUPS = [
    {
      title: 'Dashboard', icon: LayoutDashboard,
      items: [
        { id: 'tp-dashboard', label: 'My Dashboard' },
        { id: 'tp-today', label: "Today's Overview" },
        { id: 'tp-notif', label: 'My Notifications' },
        { id: 'tp-tasks', label: 'Pending Tasks' },
      ],
    },
    {
      title: 'My Classes', icon: Users,
      items: [
        { id: 'tp-cls-assigned', label: 'My Assigned Classes' },
        { id: 'tp-cls-mine', label: 'My Class (Class Teacher)' },
        { id: 'tp-cls-list', label: 'Class-wise Student List' },
        { id: 'tp-cls-profiles', label: 'Student Profiles' },
        { id: 'tp-cls-perf', label: 'Class Performance' },
        { id: 'tp-cls-act', label: 'Class Activities' },
        { id: 'tp-cls-ann', label: 'Class Announcements' },
      ],
    },
    {
      title: 'My Subjects', icon: BookOpen,
      items: [
        { id: 'tp-sub-assigned', label: 'My Assigned Subjects' },
        { id: 'tp-sub-classes', label: 'Subject-wise Classes' },
        { id: 'tp-sub-students', label: 'Subject-wise Students' },
        { id: 'tp-sub-chapters', label: 'Chapter Management' },
        { id: 'tp-sub-syllabus', label: 'Syllabus Progress' },
        { id: 'tp-sub-materials', label: 'Teaching Materials' },
      ],
    },
    {
      title: 'Timetable', icon: Calendar,
      items: [
        { id: 'tp-tt-my', label: 'My Timetable' },
        { id: 'tp-tt-class', label: 'Class-wise Timetable' },
        { id: 'tp-tt-subject', label: 'Subject-wise Timetable' },
        { id: 'tp-tt-free', label: 'Free Periods' },
        { id: 'tp-tt-sub', label: 'Substitution Schedule' },
      ],
    },
    {
      title: 'Student Attendance', icon: CheckSquare,
      items: [
        { id: 'tp-att-mark', label: 'Mark Attendance' },
        { id: 'tp-att-today', label: "Today's Attendance" },
        { id: 'tp-att-class', label: 'Class-wise Attendance' },
        { id: 'tp-att-student', label: 'Student-wise Attendance' },
        { id: 'tp-att-hist', label: 'Attendance History' },
        { id: 'tp-att-absent', label: 'Absent Students' },
        { id: 'tp-att-late', label: 'Late Arrivals' },
        { id: 'tp-att-rep', label: 'Attendance Reports' },
        { id: 'tp-att-corr', label: 'Attendance Correction Requests' },
      ],
    },
    {
      title: 'Homework & Assignments', icon: FileText,
      items: [
        { id: 'tp-hw-create', label: 'Create Homework' },
        { id: 'tp-hw-assign', label: 'Assign Homework' },
        { id: 'tp-hw-mine', label: 'My Homework' },
        { id: 'tp-hw-subs', label: 'Student Submissions' },
        { id: 'tp-hw-eval', label: 'Check & Evaluate Homework' },
        { id: 'tp-hw-feedback', label: 'Homework Feedback' },
        { id: 'tp-hw-pending', label: 'Pending Submissions' },
        { id: 'tp-hw-reports', label: 'Homework Reports' },
      ],
    },
    {
      title: 'Quiz Management', icon: CheckSquare,
      items: [
        { id: 'qz-dashboard', label: 'Quiz Dashboard' },
        { id: 'qz-create', label: 'Create / Upload Quiz' },
        { id: 'qz-mine', label: 'My Created Quizzes' },
        { id: 'qz-assign-class', label: 'Assign Quiz to Class' },
        { id: 'qz-assign-students', label: 'Assign Quiz to Selected Students' },
        { id: 'qz-active', label: 'Active Quizzes' },
        { id: 'qz-scheduled', label: 'Scheduled Quizzes' },
        { id: 'qz-attempts', label: 'Student Quiz Attempts' },
        { id: 'qz-results', label: 'Quiz Results & Marks' },
        { id: 'qz-pending', label: 'Pending Quiz Attempts' },
        { id: 'qz-reports', label: 'Quiz Performance Reports' },
        { id: 'qz-settings', label: 'Quiz Settings' },
      ],
    },
    {
      title: 'Examinations & Results', icon: GraduationCap,
      items: [
        { id: 'tp-ex-sched', label: 'Examination Schedule' },
        { id: 'tp-ex-tests', label: 'Create Class Tests' },
        { id: 'tp-ex-enter', label: 'Enter Marks' },
        { id: 'tp-ex-manage', label: 'Manage Marks' },
        { id: 'tp-ex-results', label: 'Student Results' },
        { id: 'tp-ex-subj', label: 'Subject-wise Performance' },
        { id: 'tp-ex-class', label: 'Class Performance Reports' },
        { id: 'tp-ex-card', label: 'Report Card Preview' },
      ],
    },
    {
      title: 'Smart Learning Academy', icon: Sparkles,
      items: [
        { id: 'tp-lrn-ai', label: 'AI Teacher Progress' },
        { id: 'tp-lrn-abacus', label: 'Abacus Progress' },
        { id: 'tp-lrn-vedic', label: 'Vedic Maths Progress' },
        { id: 'tp-lrn-brain', label: 'Brain Gym Activities' },
        { id: 'tp-lrn-gk', label: 'GK Activities' },
        { id: 'tp-lrn-news', label: 'Daily News Tasks' },
        { id: 'tp-lrn-writing', label: 'Reading & Writing Progress' },
        { id: 'tp-lrn-reports', label: 'Student Learning Reports' },
      ],
    },
    {
      title: 'Communication', icon: MessageSquare,
      items: [
        { id: 'tp-com-parents', label: 'Parent Messages' },
        { id: 'tp-com-class', label: 'My Class Parents' },
        { id: 'tp-com-subj', label: 'Subject-wise Parent Communication' },
        { id: 'tp-com-ann', label: 'Class Announcements' },
        { id: 'tp-com-notices', label: 'School Notices' },
        { id: 'tp-com-hist', label: 'Message History' },
      ],
    },
    {
      title: 'Leave & Attendance', icon: CalendarClock,
      items: [
        { id: 'tp-lv-att', label: 'My Staff Attendance' },
        { id: 'tp-lv-checkin', label: 'Check In / Check Out' },
        { id: 'tp-lv-apply', label: 'Apply for Leave' },
        { id: 'tp-lv-mine', label: 'My Leave Requests' },
        { id: 'tp-lv-hist', label: 'Leave History' },
      ],
    },
    {
      title: 'Study Materials', icon: Library,
      items: [
        { id: 'tp-mat-upload', label: 'Upload Study Materials' },
        { id: 'tp-mat-mine', label: 'My Uploaded Materials' },
        { id: 'tp-mat-textbook', label: 'Textbook Resources' },
        { id: 'tp-mat-notes', label: 'Notes & Worksheets' },
        { id: 'tp-mat-share', label: 'Share with Assigned Classes' },
      ],
    },
    {
      title: 'My Profile', icon: ShieldCheck,
      items: [
        { id: 'tp-prof-personal', label: 'Personal Information' },
        { id: 'tp-prof-work', label: 'Professional Details' },
        { id: 'tp-prof-resp', label: 'My Responsibilities' },
        { id: 'tp-prof-class', label: 'My Class Teacher Assignment' },
        { id: 'tp-prof-subject', label: 'My Subject Assignments' },
        { id: 'tp-prof-docs', label: 'My Documents' },
      ],
    },
    {
      title: 'Account Settings', icon: Settings,
      items: [
        { id: 'tp-set-pw', label: 'Change Password' },
        { id: 'tp-set-sec', label: 'Security Settings' },
        { id: 'tp-set-logins', label: 'Login History' },
        { id: 'tp-set-logout', label: 'Logout' },
      ],
    },
  ]
  const TEACHER_SIDEBAR_IDS = new Set(TEACHER_SIDEBAR_GROUPS.flatMap((g) => g.items.map((x) => x.id)))

  const STUDENT_SUBMENU = [
    { id: 'stu-dashboard', label: 'Students Dashboard' },
    { id: 'stu-all', label: 'All Students' },
    { id: 'stu-add', label: 'Add New Student' },
    { id: 'stu-profile', label: 'Student Profile' },
    { id: 'stu-parents', label: 'Parent / Guardian Details' },
    { id: 'stu-assign', label: 'Assign Class & Division' },
    { id: 'stu-promote', label: 'Student Promotion' },
    { id: 'stu-docs', label: 'Student Documents' },
    { id: 'stu-io', label: 'Import / Export Students' },
    { id: 'stu-progress', label: 'Attendance & Academic Progress' },
  ]
  const STUDENT_SUBMENU_IDS = new Set(STUDENT_SUBMENU.map((x) => x.id))

  const ATTENDANCE_SUBMENU_GROUPS = [
    {
      heading: 'OVERVIEW',
      items: [
        { id: 'att-dashboard', label: 'Attendance Dashboard' },
        { id: 'att-today', label: "Today's Attendance" },
        { id: 'att-calendar', label: 'Attendance Calendar' },
      ],
    },
    {
      heading: 'STUDENT ATTENDANCE',
      items: [
        { id: 'att-mark', label: 'Mark Student Attendance' },
        { id: 'att-class', label: 'Class-wise Attendance' },
        { id: 'att-student', label: 'Student-wise Attendance' },
        { id: 'att-daily-reg', label: 'Daily Attendance Register' },
        { id: 'att-monthly-reg', label: 'Monthly Attendance Register' },
        { id: 'att-absent', label: 'Absent Students' },
        { id: 'att-late', label: 'Late Arrivals' },
        { id: 'att-halfday', label: 'Half-Day Attendance' },
      ],
    },
    {
      heading: 'ATTENDANCE MONITORING',
      items: [
        { id: 'att-std-reports', label: 'Standard-wise Reports' },
        { id: 'att-div-reports', label: 'Division-wise Reports' },
        { id: 'att-subject', label: 'Subject-wise Attendance' },
        { id: 'att-low', label: 'Low Attendance Students' },
        { id: 'att-defaulters', label: 'Attendance Defaulters' },
        { id: 'att-corrections', label: 'Attendance Corrections' },
        { id: 'att-pending', label: 'Pending Attendance' },
      ],
    },
    {
      heading: 'LEAVE MANAGEMENT',
      items: [
        { id: 'att-leave-req', label: 'Leave Requests' },
        { id: 'att-leave-review', label: 'Pending Approval' },
        { id: 'att-leave-approved', label: 'Approved Leave' },
        { id: 'att-leave-rejected', label: 'Rejected Leave' },
        { id: 'att-leave-hist', label: 'Leave History' },
      ],
    },
    {
      heading: 'REPORTS & ANALYTICS',
      items: [
        { id: 'att-rep-daily', label: 'Daily Reports' },
        { id: 'att-rep-monthly', label: 'Monthly Reports' },
        { id: 'att-rep-annual', label: 'Annual Reports' },
        { id: 'att-rep-pct', label: 'Student Attendance Percentage' },
        { id: 'att-rep-compare', label: 'Class Comparison' },
        { id: 'att-export', label: 'Export PDF / Excel' },
      ],
    },
    {
      heading: 'ATTENDANCE SETTINGS',
      items: [
        { id: 'att-set-rules', label: 'Attendance Rules' },
        { id: 'att-set-days', label: 'School Working Days' },
        { id: 'att-set-holidays', label: 'Holidays Integration' },
        { id: 'att-set-late', label: 'Late Arrival Rules' },
        { id: 'att-set-half', label: 'Half-Day Rules' },
        { id: 'att-set-lock', label: 'Attendance Lock & Permissions' },
      ],
    },
  ]
  const ATTENDANCE_SUBMENU_IDS = new Set(ATTENDANCE_SUBMENU_GROUPS.flatMap((g) => g.items.map((x) => x.id)))

  const TIMETABLE_SUBMENU = [
    { id: 'tt-dashboard', label: 'Timetable Dashboard' },
    { id: 'tt-create', label: 'Create Timetable' },
    { id: 'tt-teacher', label: 'Teacher-wise Timetable' },
    { id: 'tt-student', label: 'Student / Class-wise Timetable' },
    { id: 'tt-my', label: 'My Teaching Timetable' },
    { id: 'tt-class', label: 'Class & Division Timetable' },
    { id: 'tt-subject', label: 'Subject-wise Timetable' },
    { id: 'tt-periods', label: 'Periods & Time Slots' },
    { id: 'tt-substitution', label: 'Substitution Management' },
    { id: 'tt-allocation', label: 'Teacher & Classroom Allocation' },
    { id: 'tt-weekly', label: 'Weekly / Monthly View' },
    { id: 'tt-notifications', label: 'Timetable Notifications' },
    { id: 'tt-reports', label: 'Timetable Reports' },
    { id: 'tt-settings', label: 'Timetable Settings' },
  ]
  const TIMETABLE_SUBMENU_IDS = new Set(TIMETABLE_SUBMENU.map((x) => x.id))

  const STAFF_SUBMENU_GROUPS = [
    {
      heading: 'STAFF MANAGEMENT',
      items: [
        { id: 'staff-all', label: 'All Staff' },
        { id: 'staff-add', label: 'Add New Staff' },
        { id: 'staff-teaching', label: 'Teaching Staff' },
        { id: 'staff-nonteaching', label: 'Non-Teaching Staff' },
        { id: 'staff-profiles', label: 'Staff Profiles' },
        { id: 'staff-depts', label: 'Departments & Designations' },
      ],
    },
    {
      heading: 'TEACHER ASSIGNMENTS',
      items: [
        { id: 'staff-ta-all', label: 'All Teacher Assignments' },
        { id: 'staff-ta-subject', label: 'Assign Subject Teachers' },
        { id: 'staff-ta-class', label: 'Assign Class Teachers' },
        { id: 'staff-ta-by-teacher', label: 'Teacher-wise Class Allocation' },
        { id: 'staff-ta-by-class', label: 'Class-wise Teacher Allocation' },
        { id: 'staff-ta-workload', label: 'Teacher Workload' },
        { id: 'staff-ta-history', label: 'Assignment History' },
      ],
    },
    {
      heading: 'STAFF OPERATIONS',
      items: [
        { id: 'staff-attendance', label: 'Staff Attendance' },
        { id: 'staff-leaves', label: 'Leave Management' },
        { id: 'staff-workload', label: 'Staff Timetable & Workload' },
        { id: 'staff-responsibilities', label: 'Staff Responsibilities' },
      ],
    },
    {
      heading: 'PERFORMANCE & FINANCE',
      items: [
        { id: 'staff-performance', label: 'Staff Performance' },
        { id: 'staff-payroll', label: 'Salary & Payroll' },
        { id: 'staff-slips', label: 'Salary Slips' },
        { id: 'staff-appraisals', label: 'Staff Appraisals' },
      ],
    },
    {
      heading: 'RECORDS & SETTINGS',
      items: [
        { id: 'staff-docs', label: 'Staff Documents' },
        { id: 'staff-certs', label: 'Certificates & Experience' },
        { id: 'staff-reports', label: 'Staff Reports' },
        { id: 'staff-settings', label: 'Staff Settings' },
      ],
    },
  ]
  const STAFF_SUBMENU_IDS = new Set(STAFF_SUBMENU_GROUPS.flatMap((g) => g.items.map((x) => x.id)))

  const ADMIN_SUBMENU = [
    { id: 'admin-overview', label: 'Admin Overview' },
    { id: 'admin-create', label: 'Create Sub Admin' },
    { id: 'admin-all', label: 'All Sub Admins' },
    { id: 'admin-departments', label: 'Departments & Assignments' },
    { id: 'admin-permissions', label: 'Roles & Permissions' },
    { id: 'admin-logs', label: 'Admin Activity Logs' },
    { id: 'admin-sessions', label: 'Login & Session History' },
    { id: 'admin-invitations', label: 'Pending Invitations' },
    { id: 'admin-suspended', label: 'Suspended / Deactivated Admins' },
    { id: 'admin-settings', label: 'Admin Settings' },
  ]
  const ADMIN_SUBMENU_IDS = new Set(ADMIN_SUBMENU.map((x) => x.id))

  function toggleMenu() {
    if (window.innerWidth <= 900) {
      setMenuOpen((v) => !v)
    } else {
      setSidebarOpen((v) => !v)
    }
  }

  useEffect(() => {
    api('/api/auth/me')
      .then((d) => {
        setUser(d.user)
        if (d.user?.children?.[0]) setActiveChildId(d.user.children[0].id)
      })
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function handleLogin(u) {
    setUser(u)
    setActiveChildId(u?.children?.[0]?.id || null)
    setPage(u?.role === 'Parent' ? 'today' : u?.role === 'Teacher' ? 'tp-today' : 'dashboard')
  }

  function go(id, prefill = null) {
    setNavPrefill(prefill)
    setPage(id)
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' })
    setUser(null)
    setActiveChildId(null)
    setChildMode(false)
    setPage('dashboard')
  }

  function enterChildSpace() {
    setChildMode(true)
    go('today')
  }

  function exitChildSpace() {
    const pin = window.prompt('Enter 4-digit Parent PIN to exit Child Learning Space (demo PIN: 1234):')
    if (pin === null) return
    if (pin.trim() === '1234') {
      setChildMode(false)
      go('dashboard')
    } else {
      window.alert('Incorrect Parent PIN. Stay in Learning Space.')
    }
  }

  if (checking) return <div className="login-wrap muted">Loading B.T. Shahani Navin Hind English Primary School…</div>
  if (!user) {
    return showLogin
      ? <Login onLogin={handleLogin} />
      : <PublicWebsite onOpenLogin={() => setShowLogin(true)} />
  }

  const activeChild = user.children?.find((c) => c.id === activeChildId) || user.children?.[0] || null
  const isRootAdmin = Boolean(user.is_root_admin)
  const isAdmin = user.role === 'Admin'
  const isSubAdmin = isAdmin && !isRootAdmin
  const isTeacher = user.role === 'Teacher'
  const isParent = user.role === 'Parent'
  const allowedSections = isSubAdmin && Array.isArray(user.allowed_sections)
    ? new Set(user.allowed_sections)
    : null
  const canSeeSection = (id) => {
    if (isRootAdmin) return true
    if (id === 'root-admin' || ADMIN_SUBMENU_IDS.has(id)) return false
    if (STAFF_SUBMENU_IDS.has(id)) return isAdmin && (!allowedSections || allowedSections.has('staff'))
    if (TIMETABLE_SUBMENU_IDS.has(id)) return !allowedSections || allowedSections.has('timetable')
    if (ATTENDANCE_SUBMENU_IDS.has(id)) return isAdmin && (!allowedSections || allowedSections.has('attendance'))
    if (STUDENT_SUBMENU_IDS.has(id)) return (isAdmin || isTeacher) && (!allowedSections || allowedSections.has('students'))
    if (!allowedSections) return true
    return allowedSections.has(id)
  }

  const sections = [
    {
      title: 'Core',
      items: [
        { id: 'today', label: 'Today', icon: PlayCircle },
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        ...(isParent ? [{ id: 'diary', label: 'School Diary', icon: BookOpen }] : []),
        { id: 'students', label: isParent ? 'My Children' : 'Students', icon: Users },
      ],
    },
    {
      title: 'School Work',
      items: [
        { id: 'timetable', label: 'Timetable', icon: Calendar },
        { id: 'tt-calendar', label: 'School Calendar', icon: CalendarClock },
        { id: 'attendance', label: 'Student Attendance', icon: CheckSquare },
        { id: 'homework', label: 'Homework', icon: FileText },
        { id: 'marks', label: 'Exams & Results', icon: GraduationCap },
        { id: 'school-toppers', label: 'School Toppers', icon: Trophy },
        ...(!isTeacher ? [{ id: 'fees', label: 'Fees & Receipts', icon: CreditCard }] : []),
        { id: 'comms', label: 'Notices & Chat', icon: MessageSquare },
        { id: 'transport', label: 'Transport', icon: Bus },
        { id: 'library', label: 'Library', icon: Library },
      ],
    },
    {
      title: 'Smart Learning',
      items: [
        { id: 'ai-teacher', label: 'AI Cartoon Teacher', icon: Smile },
        { id: 'abacus', label: 'Abacus Academy', icon: Calculator },
        { id: 'vedic', label: 'Vedic Maths', icon: Sparkles },
        { id: 'brain-gym', label: 'Brain Gym', icon: Brain },
        { id: 'daily-news', label: '2-Min Daily News', icon: Newspaper },
        { id: 'writing', label: 'Reading & Writing', icon: PenTool },
        { id: 'academy', label: 'GK Academy', icon: BookOpen },
        ...(isParent ? [{ id: 'scheduler', label: 'Daily Planner', icon: CalendarClock }] : []),
        ...(isParent ? [{ id: 'my-quizzes', label: 'My Quizzes', icon: CheckSquare }] : []),
        { id: 'championship', label: 'Championship', icon: Trophy },
      ],
    },
    {
      title: 'Intelligence & Admin',
      items: [
        { id: 'ai-suite', label: 'AI Automation', icon: Bot },
        ...(isAdmin || isTeacher ? [{ id: 'reports', label: 'Reports & Analytics', icon: BarChart3 }] : []),
        ...(isAdmin || isTeacher ? [{ id: 'content-hub', label: 'Content Hub', icon: FolderCheck }] : []),
        ...(isAdmin || isTeacher ? [{ id: 'manage-learning', label: 'GK Approvals', icon: Settings }] : []),
        ...(isParent ? [{ id: 'privacy', label: 'Privacy & Consent', icon: ShieldCheck }] : []),
        ...(isRootAdmin ? [{ id: 'toppers-mgmt', label: 'Toppers Management', icon: Trophy }] : []),
        ...(isRootAdmin ? [{ id: 'website-mgmt', label: 'Website Management', icon: Sparkles }] : []),
        ...(isRootAdmin ? [{ id: 'root-admin', label: 'Admin Management', icon: ShieldCheck }] : []),
        ...(isAdmin ? [{ id: 'staff', label: 'Staff Management', icon: Users }] : []),
        ...(isAdmin ? [{ id: 'audit', label: 'Audit Logs', icon: ShieldCheck }] : []),
      ],
    },
  ]

  const initials = (user.full_name || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="app-shell">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}

      <aside className={`sidebar ${menuOpen ? 'open' : ''} ${sidebarOpen ? '' : 'collapsed'}`}>
        <div className="sidebar-brand-row">
          <div className="brand-link" onClick={() => go(isParent ? 'today' : 'dashboard')}>
            <div className="brand-icon-box">
              <GraduationCap size={19} />
            </div>
            <div>
              <div className="brand-name">B.T. Shahani Navin Hind</div>
              <div className="brand-sub">English Primary School · Pune</div>
            </div>
          </div>
          <button type="button" className="icon-btn-light mobile-only" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        {isParent && user.children?.length > 0 && !childMode && (
          <div className="child-switcher">
            <div className="child-switcher-label">Selected Child</div>
            <select
              value={activeChild?.id || ''}
              onChange={(e) => setActiveChildId(Number(e.target.value))}
            >
              {user.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} (Std {c.std_number}-{c.division_name})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%', marginTop: 8, background: '#FFF8F0', color: '#702C32', fontWeight: 700 }}
              onClick={enterChildSpace}
            >
              Open Child Learning Space
            </button>
          </div>
        )}

        {isParent && childMode && activeChild && (
          <div className="child-switcher">
            <div className="child-switcher-label">Child Learning Mode</div>
            <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: 13.5 }}>
              {activeChild.full_name}
            </div>
            <div style={{ fontSize: 11, opacity: 0.85, color: '#FFFFFF' }}>
              Standard {activeChild.std_number}-{activeChild.division_name}
            </div>
          </div>
        )}

        <div className="sidebar-scroll">
          {isParent && childMode ? (
            <div className="nav-section">
              <div className="nav-section-title">My Learning Space</div>
              {[
                { id: 'today', label: 'My Learning Dashboard', icon: PlayCircle },
                { id: 'cls-subjects', label: 'My Subjects', icon: BookOpen },
                { id: 'ai-teacher', label: 'AI Teachers', icon: Smile },
                { id: 'homework', label: 'My Homework', icon: FileText },
                { id: 'my-quizzes', label: 'My Quizzes', icon: CheckSquare },
                { id: 'abacus', label: 'Abacus Academy', icon: Calculator },
                { id: 'vedic', label: 'Vedic Maths', icon: Sparkles },
                { id: 'brain-gym', label: 'Brain Gym', icon: Brain },
                { id: 'academy', label: 'GK Academy', icon: BookOpen },
                { id: 'daily-news', label: 'Daily News', icon: Newspaper },
                { id: 'writing', label: 'Reading & Writing', icon: PenTool },
                { id: 'cls-progress', label: 'My Progress', icon: Trophy },
              ].map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" className={`nav-btn ${page === id ? 'active' : ''}`} onClick={() => go(id)}>
                  <Icon size={17} strokeWidth={2} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ) : isTeacher ? (
            <div className="nav-section">
              <div className="nav-section-title">Teacher Portal</div>
              {TEACHER_SIDEBAR_GROUPS.map(({ title, icon: Icon, items }) => {
                const isOpen = tpOpenGroup === title
                const anyActive = items.some((it) => it.id === page)
                return (
                  <div key={title}>
                    <button
                      type="button"
                      className={`nav-btn ${anyActive ? 'active' : ''}`}
                      onClick={() => setTpOpenGroup(isOpen ? '' : title)}
                      style={{ justifyContent: 'space-between' }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Icon size={17} strokeWidth={2} />
                        <span>{title}</span>
                      </span>
                      {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </button>
                    {isOpen && (
                      <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                        {items.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                            onClick={() => (sub.id === 'tp-set-logout' ? logout() : go(sub.id))}
                            style={{ fontSize: 12.2, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                          >
                            <span>{sub.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : sections.map((sec) => {
            const visibleItems = sec.items.filter((item) => canSeeSection(item.id))
            if (visibleItems.length === 0) return null
            return (
              <div key={sec.title} className="nav-section">
                <div className="nav-section-title">{sec.title}</div>
                {visibleItems.map(({ id, label, icon: Icon }) => {
                  if (id === 'toppers-mgmt' && isRootAdmin) {
                    const anyTopActive = TOPPERS_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyTopActive ? 'active' : ''}`}
                          onClick={() => setTopMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {topMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {topMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                            {TOPPERS_SUBMENU.map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                onClick={() => go(sub.id)}
                                style={{ fontSize: 12.2, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                              >
                                <span>{sub.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'website-mgmt' && isRootAdmin) {
                    const anyWebActive = WEBSITE_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyWebActive ? 'active' : ''}`}
                          onClick={() => setWebMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {webMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {webMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                            {WEBSITE_SUBMENU.map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                onClick={() => go(sub.id)}
                                style={{ fontSize: 12.5, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                              >
                                <span>{sub.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'root-admin' && isRootAdmin) {
                    const anySubActive = page === 'root-admin' || ADMIN_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anySubActive ? 'active' : ''}`}
                          onClick={() => setAdminMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {adminMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {adminMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                            {ADMIN_SUBMENU.map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                onClick={() => go(sub.id)}
                                style={{ fontSize: 12.5, padding: '6px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                              >
                                <span>{sub.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'students' && (isAdmin || isTeacher)) {
                    const anyStuActive = page === 'students' || STUDENT_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyStuActive ? 'active' : ''}`}
                          onClick={() => setStuMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {stuMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {stuMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                            {STUDENT_SUBMENU.map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                onClick={() => go(sub.id)}
                                style={{ fontSize: 12.5, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                              >
                                <span>{sub.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'attendance' && isAdmin) {
                    const anyAttActive = page === 'attendance' || ATTENDANCE_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyAttActive ? 'active' : ''}`}
                          onClick={() => setAttMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {attMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {attMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 18, marginTop: 4, marginBottom: 6 }}>
                            {ATTENDANCE_SUBMENU_GROUPS.map((grp) => (
                              <div key={grp.heading} style={{ marginBottom: 6 }}>
                                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', opacity: 0.65, padding: '4px 10px 2px', color: '#FFFFFF' }}>
                                  {grp.heading}
                                </div>
                                {grp.items.map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                    onClick={() => go(sub.id)}
                                    style={{ fontSize: 12.2, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                                  >
                                    <span>{sub.label}</span>
                                  </button>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'timetable' && (isAdmin || isTeacher)) {
                    const anyTtActive = page === 'timetable' || TIMETABLE_SUBMENU_IDS.has(page)
                    const visibleTtSubs = isAdmin
                      ? TIMETABLE_SUBMENU
                      : TIMETABLE_SUBMENU.filter((x) => ['tt-dashboard', 'tt-my', 'tt-class', 'tt-subject', 'tt-weekly', 'tt-notifications'].includes(x.id))
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyTtActive ? 'active' : ''}`}
                          onClick={() => setTimetableMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {timetableMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {timetableMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 20, marginTop: 2, marginBottom: 4 }}>
                            {visibleTtSubs.map((sub) => (
                              <button
                                key={sub.id}
                                type="button"
                                className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                onClick={() => go(sub.id)}
                                style={{ fontSize: 12.5, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                              >
                                <span>{sub.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  if (id === 'staff' && isAdmin) {
                    const anyStaffActive = page === 'staff' || STAFF_SUBMENU_IDS.has(page)
                    return (
                      <div key={id}>
                        <button
                          type="button"
                          className={`nav-btn ${anyStaffActive ? 'active' : ''}`}
                          onClick={() => setStaffMenuOpen((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Icon size={17} strokeWidth={2} />
                            <span>{label}</span>
                          </span>
                          {staffMenuOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                        {staffMenuOpen && (
                          <div style={{ display: 'grid', gap: 2, paddingLeft: 18, marginTop: 4, marginBottom: 6 }}>
                            {STAFF_SUBMENU_GROUPS.map((grp) => (
                              <div key={grp.heading} style={{ marginBottom: 6 }}>
                                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', opacity: 0.65, padding: '4px 10px 2px', color: '#FFFFFF' }}>
                                  {grp.heading}
                                </div>
                                {grp.items.map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    className={`nav-btn ${page === sub.id ? 'active' : ''}`}
                                    onClick={() => go(sub.id)}
                                    style={{ fontSize: 12.5, padding: '5px 10px', opacity: page === sub.id ? 1 : 0.88 }}
                                  >
                                    <span>{sub.label}</span>
                                  </button>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  }
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`nav-btn ${page === id ? 'active' : ''}`}
                      onClick={() => go(id)}
                    >
                      <Icon size={17} strokeWidth={2} />
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>

        <div className="sidebar-footer">
          {isParent && childMode ? (
            <button type="button" className="nav-btn" onClick={exitChildSpace} style={{ background: 'rgba(255,255,255,0.14)' }}>
              <ShieldCheck size={17} strokeWidth={2} />
              <span>Exit to Parent Portal</span>
            </button>
          ) : (
            <>
              <div className="user-row">
                <div className="user-avatar">{initials}</div>
                <div className="user-chip">
                  <strong>{user.full_name}</strong>
                  <span>{user.role} · {user.email}</span>
                </div>
              </div>
              <button type="button" className="nav-btn" onClick={logout}>
                <LogOut size={17} strokeWidth={2} />
                <span>Sign Out</span>
              </button>
            </>
          )}
        </div>
      </aside>

      <div className="content-col">
        <NotificationBar
          user={user}
          activeChild={activeChild}
          onNavigate={go}
          menuOpen={menuOpen}
          sidebarOpen={sidebarOpen}
          onToggleMenu={toggleMenu}
        />
        <main className="main">
          {isSubAdmin && !canSeeSection(page) ? (
            <div className="card">
              <h2>Access Restricted</h2>
              <p className="muted">
                The Root Admin has not granted your Sub Admin account access to the <strong>{page}</strong> section.
              </p>
            </div>
          ) : (
            <>
              {isTeacher && TEACHER_SIDEBAR_IDS.has(page) && (
                <TeacherPortalPage view={page} user={user} onNavigate={go} onLogout={logout} navPrefill={navPrefill} />
              )}
              {page === 'today' && (isTeacher ? <TeacherToday user={user} onNavigate={go} /> : <TodayScreen user={user} activeChild={activeChild} />)}
              {page === 'dashboard' && (isRootAdmin ? <RootDashboard onNavigate={go} /> : <Dashboard user={user} activeChild={activeChild} onNavigate={go} />)}
              {page === 'diary' && isParent && <Diary activeChild={activeChild} />}
              {(page === 'students' || STUDENT_SUBMENU_IDS.has(page)) && (
                isParent
                  ? <StudentsPage user={user} />
                  : <StudentManagementPage view={STUDENT_SUBMENU_IDS.has(page) ? page : 'stu-dashboard'} user={user} onNavigate={go} />
              )}
              {page === 'tt-calendar' && (
                <div>
                  <SchoolCalendarActions user={user} />
                  <TimetableManagementPage view="tt-weekly" user={user} onNavigate={go} />
                </div>
              )}
              {(page === 'timetable' || TIMETABLE_SUBMENU_IDS.has(page)) && (
                isParent
                  ? (
                    <div>
                      <div className="page-header">
                        <div>
                          <h1>{activeChild ? `${activeChild.full_name}'s Weekly Timetable` : 'Class Timetable'}</h1>
                          <div className="muted">Complete weekly schedule with timings, subjects, teachers, rooms, breaks &amp; substituted classes.</div>
                        </div>
                      </div>
                      <ClassTimetableView meta={{ divisions: activeChild ? [{ id: activeChild.division_id, std_number: activeChild.std_number, division_name: activeChild.division_name }] : [] }} defaultDivisionId={activeChild?.division_id} lockToDivision={true} />
                    </div>
                  )
                  : <TimetableManagementPage view={TIMETABLE_SUBMENU_IDS.has(page) ? page : 'tt-dashboard'} user={user} onNavigate={go} />
              )}
              {(page === 'attendance' || ATTENDANCE_SUBMENU_IDS.has(page)) && (
                isAdmin
                  ? <AttendanceManagementPage view={ATTENDANCE_SUBMENU_IDS.has(page) ? page : 'att-dashboard'} user={user} onNavigate={go} />
                  : <AttendancePage user={user} activeChild={activeChild} />
              )}
              {page === 'homework' && <HomeworkPage user={user} activeChild={activeChild} prefill={navPrefill} />}
              {page === 'marks' && <MarksPage user={user} activeChild={activeChild} />}
              {page === 'fees' && !isTeacher && <FeesPage user={user} activeChild={activeChild} />}
              {page === 'comms' && <CommunicationPage user={user} activeChild={activeChild} />}
              {page === 'transport' && <TransportPage user={user} />}
              {page === 'library' && <LibraryPage user={user} />}
              {page === 'reports' && (isAdmin || isTeacher) && <ReportsPage />}
              {page === 'ai-suite' && <AiSuite user={user} activeChild={activeChild} />}
              {page === 'abacus' && <AbacusAcademy activeChild={activeChild} />}
              {page === 'vedic' && <VedicMaths activeChild={activeChild} />}
              {page === 'brain-gym' && <BrainGym activeChild={activeChild} />}
              {page === 'daily-news' && <DailyNews user={user} />}
              {page === 'writing' && <ReadingWriting user={user} activeChild={activeChild} />}
              {page === 'ai-teacher' && <CartoonTeacher activeChild={activeChild} />}
              {page === 'scheduler' && isParent && <DailyScheduler activeChild={activeChild} />}
              {page === 'cls-subjects' && isParent && <ChildMySubjectsView activeChild={activeChild} onNavigate={go} />}
              {page === 'cls-progress' && isParent && <ChildMyProgressView activeChild={activeChild} />}
              {page === 'my-quizzes' && isParent && <StudentMyQuizzesPage activeChild={activeChild} />}
              {page === 'championship' && <Championship activeChild={activeChild} />}
              {page === 'academy' && <Academy activeChild={activeChild} />}
              {page === 'content-hub' && (isAdmin || isTeacher) && <ContentHub user={user} />}
              {page === 'manage-learning' && (isAdmin || isTeacher) && <ManageLearning user={user} prefill={navPrefill} />}
              {page === 'privacy' && isParent && <PrivacyCenter activeChild={activeChild} />}
              {TOPPERS_SUBMENU_IDS.has(page) && isRootAdmin && (
                <ToppersManagementPage view={page} user={user} onNavigate={go} />
              )}
              {page === 'school-toppers' && <InternalToppersView />}
              {WEBSITE_SUBMENU_IDS.has(page) && isRootAdmin && (
                <WebsiteManagementPage view={page} onNavigate={go} />
              )}
              {(page === 'root-admin' || ADMIN_SUBMENU_IDS.has(page)) && isRootAdmin && (
                <RootAdminPage view={ADMIN_SUBMENU_IDS.has(page) ? page : 'admin-overview'} onNavigate={go} />
              )}
              {(page === 'staff' || STAFF_SUBMENU_IDS.has(page)) && isAdmin && (
                <StaffManagementPage view={STAFF_SUBMENU_IDS.has(page) ? page : 'staff-all'} onNavigate={go} />
              )}
              {page === 'audit' && isAdmin && <AuditPage />}
            </>
          )}
        </main>
      </div>
    </div>
  )
}
