import {
  ArrowUpRight,
  BarChart3,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  Sparkles,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getInitials } from '../lib/format'
import { BrandMark } from './BrandMark'
import { buttonClass, IconButton } from './UiPrimitives'

export function WorkspaceLayout({
  title,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search projects...',
  headerAction,
  children,
}: {
  title: string
  searchValue?: string
  onSearchChange?: (val: string) => void
  searchPlaceholder?: string
  headerAction?: ReactNode
  children: ReactNode
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/projects?new=1', label: 'New Startup Idea', icon: Sparkles },
    ...(user?.role === 'admin'
      ? [{ to: '/admin', label: 'Admin Analytics', icon: Shield }]
      : []),
    { to: '/', label: 'Landing Page', icon: Home },
  ]

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full bg-ink text-white px-4 py-6 rounded-3xl">
      <div>
        <div className="flex items-center justify-between px-2 mb-8">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <span className="font-display font-bold text-sm tracking-[0.14em] uppercase">
              StartupGen
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isQueryLink = item.to.includes('?')
            return (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                    isActive && !isQueryLink
                      ? 'bg-lime text-ink font-semibold shadow-sm'
                      : 'text-white/60 hover:bg-white/8 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <div className="space-y-3 mt-6">
        <div className="rounded-2xl bg-lime text-ink p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">AI Pipeline</span>
            <Link
              to="/projects"
              className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-ink hover:scale-105 transition"
              aria-label="Open projects"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <p className="text-sm font-semibold leading-snug">Export your 12-section plan</p>
          <p className="mt-1 text-[11px] text-ink/70 leading-snug">
            Reuses saved analysis, Tavily research &amp; financial math.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-white/60 hover:bg-white/8 hover:text-white transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-canvas text-ink p-2.5 sm:p-4 lg:p-5 pb-24 lg:pb-5">
      <div className="mx-auto max-w-[1440px] flex gap-5 items-stretch min-h-[calc(100vh-2.5rem)]">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-[248px] shrink-0 sticky top-5 h-[calc(100vh-2.5rem)] no-print">
          {sidebarContent}
        </aside>

        {/* Mobile drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="relative z-10 w-[272px] p-3 h-full">{sidebarContent}</div>
          </div>
        )}

        {/* Main workspace */}
        <main className="flex-1 min-w-0 flex flex-col gap-5 px-1 sm:px-2 py-1">
          <header className="flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <IconButton
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden w-10 h-10 bg-surface shadow-card"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </IconButton>
              <h1 className="font-display text-xl sm:text-2xl lg:text-[26px] font-semibold text-ink truncate">
                {title}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
              {onSearchChange && (
                <div className="hidden sm:flex items-center gap-2 rounded-full bg-surface border border-line px-4 py-2 w-56 md:w-64 shadow-card">
                  <Search className="w-4 h-4 text-ink-muted shrink-0" />
                  <input
                    type="text"
                    value={searchValue ?? ''}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                  />
                </div>
              )}

              {headerAction}

              <div className="flex items-center gap-2 rounded-full bg-surface border border-line pl-1.5 pr-3 py-1 shadow-card">
                <div className="w-8 h-8 rounded-full bg-purple text-white text-xs font-bold flex items-center justify-center">
                  {getInitials(user?.full_name ?? 'SG')}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-ink max-w-[120px] truncate">
                    {user?.full_name}
                  </p>
                  <p className="text-[10px] text-ink-muted capitalize">{user?.role}</p>
                </div>
              </div>
            </div>
          </header>

          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 rounded-full bg-ink px-3 py-2 flex items-center gap-2 shadow-float no-print">
        {[
          { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
          { to: '/projects', icon: FolderKanban, label: 'Projects' },
          { to: '/projects?new=1', icon: Plus, label: 'New project' },
          ...(user?.role === 'admin'
            ? [{ to: '/admin', icon: BarChart3, label: 'Admin' }]
            : []),
          { to: '/', icon: Home, label: 'Home' },
        ].map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.to === '/'}
              aria-label={item.label}
              className={({ isActive }) =>
                `w-11 h-11 rounded-full flex items-center justify-center transition ${
                  isActive && !item.to.includes('?')
                    ? 'bg-lime text-ink'
                    : 'text-white/55 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5" />
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}

export { buttonClass }
