import { Outlet, NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  CheckSquare,
  BookOpen,
  GraduationCap,
  BarChart3,
  TrendingUp,
  Settings,
  Zap,
} from 'lucide-react'
import { clsx } from 'clsx'

const NAV_ITEMS = [
  { to: '/dashboard',   label: 'Dashboard',    Icon: LayoutDashboard },
  { to: '/today',       label: 'Today',        Icon: CheckSquare },
  { to: '/routines',    label: 'Routines',     Icon: BookOpen },
  { to: '/subjects',    label: 'Subjects',     Icon: GraduationCap },
  { to: '/consistency', label: 'Consistency',  Icon: TrendingUp },
  { to: '/analytics',   label: 'Analytics',    Icon: BarChart3 },
  { to: '/settings',    label: 'Settings',     Icon: Settings },
]

export default function AppLayout() {
  const location = useLocation()

  return (
    <div className="flex h-screen overflow-hidden bg-surface-bg">
      {/* ── Desktop sidebar ── */}
      <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-surface-border bg-surface-card">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-surface-border">
          <div className="w-8 h-8 rounded-lg bg-violet-500 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-bold text-ink tracking-tight">HabitFlow</span>
        </div>

        {/* Nav links */}
        <nav className="flex-1 px-2 py-4 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                clsx('nav-item', isActive && 'active')
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-surface-border">
          <p className="text-xs text-ink-faint">HabitFlow v1.0</p>
        </div>
      </aside>

      {/* ── Main content ── */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto pb-16 md:pb-0">
          <Outlet />
        </div>
      </main>

      {/* ── Mobile bottom tab bar ── */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-surface-card border-t border-surface-border z-40 safe-b">
        <div className="flex">
          {NAV_ITEMS.map(({ to, label, Icon }) => {
            const active = location.pathname.startsWith(to)
            return (
              <NavLink
                key={to}
                to={to}
                className={clsx(
                  'flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
                  active ? 'text-violet-600' : 'text-ink-muted',
                )}
              >
                <Icon className={clsx('w-5 h-5', active && 'text-violet-600')} />
                {label}
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
