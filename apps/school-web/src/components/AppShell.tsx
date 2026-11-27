import * as Dialog from '@radix-ui/react-dialog';
import { Link, Navigate, Outlet } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowRightLeft, BedDouble, Compass, BookOpen, Bot, Building2, Bus, Calculator, ChartLine, CalendarDays, ClipboardCheck, CreditCard, FileText, GraduationCap, Home, KeyRound, LayoutDashboard, Library, LifeBuoy, LogOut, Menu, MessageSquare, NotebookPen, PanelLeftClose, PanelLeftOpen, PenLine, Plane, RotateCcw, School, Settings, Shapes, Sprout, Table2, Target, Trophy, type LucideIcon, UserCog, UserPlus, Users, UsersRound, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../data/api';
import { useSchool } from '../data/queries';
import { type NavItem, navFor } from '../domain/access';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { useSession } from '../session';
import { getCapability, type CapabilityKey } from '@nurtura/capabilities';
import { Avatar, Select } from './ui';

/** Compact planned marker for the sidebar, so long labels are not truncated. */
function PlannedChip({ capability }: { capability: CapabilityKey }) {
  const milestone = getCapability(capability).milestone;
  return (
    <span title={`Planned for milestone ${milestone}`} className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
      {milestone}<span className="sr-only"> planned</span>
    </span>
  );
}

const ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  'my-class': School,
  children: Users,
  students: GraduationCap,
  attendance: ClipboardCheck,
  assignments: BookOpen,
  fees: Wallet,
  calendar: CalendarDays,
  results: FileText,
  messages: MessageSquare,
  exams: PenLine,
  opportunities: Trophy,
  settings: Settings,
  me: Home,
  'student-accounts': KeyRound,
  support: LifeBuoy,
  subscription: CreditCard,
  classes: Shapes,
  admissions: UserPlus,
  timetable: Table2,
  'lesson-plans': NotebookPen,
  development: Sprout,
  boarding: BedDouble,
  transfers: ArrowRightLeft,
  account: UserCog,
  analytics: ChartLine,
  assistant: Bot,
  library: Library,
  transport: Bus,
  campuses: Building2,
  accounting: Calculator,
  improvement: Target,
  staff: UsersRound,
  leave: Plane,
  guide: Compass,
};

const COLLAPSE_KEY = 'nurtura.sidebar.collapsed';
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">N</span>
      {!compact && 'Nurtura'}
      {compact && <span className="sr-only">Nurtura</span>}
    </span>
  );
}

function DemoBanner() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 print:hidden">
      <span>
        <strong>Demo environment.</strong> Synthetic school data; nothing is saved to a server or sent to real people. Demo date: {formatDate(DEMO_TODAY, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.
      </span>
      <button onClick={() => api.reset()} className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
        <RotateCcw className="size-3" aria-hidden /> Reset demo
      </button>
    </div>
  );
}

function NavLinks({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const Icon = ICONS[item.key] ?? LayoutDashboard;
        return (
          <li key={item.key}>
            <Link
              to={item.to}
              onClick={onNavigate}
              title={collapsed ? (item.planned ? `${item.label} (planned)` : item.label) : undefined}
              className={clsx(
                'group flex min-h-10 items-center gap-3 rounded-lg text-sm font-medium text-ink hover:bg-canvas',
                collapsed ? 'justify-center px-0' : 'px-3',
              )}
              activeProps={{ className: 'bg-brand-50 text-brand-800 hover:bg-brand-50' }}
            >
              <span className="relative">
                <Icon className={clsx('size-5 shrink-0', item.planned ? 'text-slate-400' : 'text-current')} aria-hidden />
                {collapsed && item.planned && <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-slate-300" aria-hidden />}
              </span>
              {collapsed ? (
                <span className="sr-only">{item.label}{item.planned ? ' (planned)' : ''}</span>
              ) : (
                <>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.planned && <PlannedChip capability={item.planned} />}
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell() {
  const { persona, signOut, campusId, setCampusId } = useSession();
  const school = useSchool();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  if (!persona) return <Navigate to="/sign-in" />;

  const nav = navFor(persona.role);
  const campusLocked = persona.campusId !== null;
  const showCampusSwitcher = !campusLocked && persona.role !== 'parent' && (school.data?.campuses.length ?? 0) > 1;
  const toggle = () => {
    setCollapsed((previous) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, previous ? '0' : '1');
      } catch {
        /* preference just won't persist */
      }
      return !previous;
    });
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-1">
        {/* Desktop sidebar: full or collapsed to an icon rail */}
        <aside
          className={clsx(
            'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 lg:flex print:hidden',
            collapsed ? 'w-[4.5rem]' : 'w-64',
          )}
        >
          <div className={clsx('flex items-center py-4', collapsed ? 'justify-center px-2' : 'px-5')}>
            <div className="min-w-0">
              <Logo compact={collapsed} />
              {!collapsed && <p className="mt-1 truncate text-sm text-muted">{school.data?.name}</p>}
            </div>
          </div>
          <nav aria-label="Main" className={clsx('flex-1 overflow-y-auto', collapsed ? 'px-2' : 'px-3')}>
            <NavLinks items={nav} collapsed={collapsed} />
          </nav>
          <div className={clsx('border-t border-line py-3', collapsed ? 'px-2' : 'px-3')}>
            <button
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : undefined}
              className={clsx('flex min-h-10 w-full items-center gap-3 rounded-lg text-sm font-medium text-muted hover:bg-canvas hover:text-ink', collapsed ? 'justify-center' : 'px-3')}
            >
              {collapsed ? <PanelLeftOpen className="size-5" aria-hidden /> : <PanelLeftClose className="size-5" aria-hidden />}
              {!collapsed && 'Collapse sidebar'}
            </button>
          </div>
        </aside>

        {/* Mobile drawer */}
        <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 lg:hidden" />
            <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl focus:outline-none lg:hidden">
              <div className="flex items-center justify-between px-5 py-4">
                <Dialog.Title asChild><span><Logo /></span></Dialog.Title>
                <Dialog.Close className="rounded-lg p-2 text-muted hover:bg-canvas" aria-label="Close menu"><X className="size-5" /></Dialog.Close>
              </div>
              <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
                <NavLinks items={nav} collapsed={false} onNavigate={() => setDrawerOpen(false)} />
              </nav>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="flex min-w-0 flex-1 flex-col">
          <DemoBanner />
          <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white/95 px-4 py-3 backdrop-blur lg:px-8 print:hidden">
            <div className="flex min-w-0 items-center gap-3 text-sm">
              <button onClick={() => setDrawerOpen(true)} className="rounded-lg p-2 text-ink hover:bg-canvas lg:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </button>
              <span className="lg:hidden"><Logo compact /></span>
              {showCampusSwitcher ? (
                <div className="w-52">
                  <Select
                    size="sm"
                    label="Campus"
                    value={campusId ?? 'all'}
                    onValueChange={(value) => setCampusId(value === 'all' ? null : value)}
                    options={[{ value: 'all', label: 'All campuses' }, ...(school.data?.campuses ?? []).map((campus) => ({ value: campus.id, label: campus.name }))]}
                  />
                </div>
              ) : (
                <span className="hidden truncate text-muted sm:inline">
                  {campusLocked ? school.data?.campuses.find((campus) => campus.id === persona.campusId)?.name : school.data?.name} · {school.data?.currentTerm}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Avatar name={persona.fullName} size="sm" />
              <div className="hidden text-sm leading-tight sm:block">
                <p className="font-medium">{persona.fullName}</p>
                <p className="text-xs text-muted">{persona.title}</p>
              </div>
              <button onClick={signOut} className="rounded-lg p-2 text-muted hover:bg-canvas" aria-label="Sign out">
                <LogOut className="size-4" />
              </button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
