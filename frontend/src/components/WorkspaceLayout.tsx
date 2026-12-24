import {
  BarChart3,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { getInitials } from '../lib/format'
import { BrandMark } from './BrandMark'

type ApiHealthState = 'checking' | 'ready' | 'degraded' | 'offline'

export function WorkspaceLayout({
  title,
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search projects...',
  headerAction,
  children,
}: {
  title: string
  subtitle?: string
  searchValue?: string
  onSearchChange?: (val: string) => void
  searchPlaceholder?: string
  headerAction?: ReactNode
  children: ReactNode
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [apiState, setApiState] = useState<ApiHealthState>('checking')

  useEffect(() => {
    let alive = true
    api
      .ready()
      .then(() => {
        if (alive) setApiState('ready')
      })
      .catch(async () => {
        try {
          await api.health()
          if (alive) setApiState('degraded')
        } catch {
          if (alive) setApiState('offline')
        }
      })
    return () => {
      alive = false
    }
  }, [])

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: false },
    { to: '/projects', label: 'Projects', icon: FolderKanban, end: false },
    ...(user?.role === 'admin'
      ? [{ to: '/admin', label: 'Admin Analytics', icon: Shield, end: false }]
      : []),
    { to: '/', label: 'Overview Site', icon: Home, end: true },
  ]

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const statusMeta: Record<ApiHealthState, { dot: string; label: string }> = {
    checking: { dot: 'bg-[#868C98] animate-pulse', label: 'Checking API...' },
    ready: { dot: 'bg-[#22C55E]', label: 'API & DB Connected' },
    degraded: { dot: 'bg-[#F59E0B]', label: 'API Live (DB Degraded)' },
    offline: { dot: 'bg-[#EF4444]', label: 'Backend Unreachable' },
  }

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full bg-[#0C0D12] text-white border-r border-white/[0.06]">
      <div className="flex flex-col min-h-0">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.06]">
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <BrandMark size={30} inverted />
            <div className="leading-none">
              <span className="font-display font-bold text-[13px] tracking-[0.14em] uppercase text-white block">
                StartupGen
              </span>
              <span className="text-[10px] text-[#7D8596] font-medium">AI Venture Studio</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary CTA */}
        <div className="px-4 pt-5 pb-3">
          <Link
            to="/projects?new=1"
            onClick={() => setDrawerOpen(false)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6F432] text-[#0C0D12] px-4 py-2.5 text-xs font-bold hover:bg-[#d6f863] transition shadow-sm"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Startup Idea</span>
          </Link>
        </div>

        {/* Nav Section */}
        <div className="px-4 pt-3">
          <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#636A79]">
            Workspace
          </p>
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-white/[0.09] text-white'
                        : 'text-[#9AA1B2] hover:bg-white/[0.05] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#C6F432]" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#C6F432]' : 'text-[#737B8C]'}`}
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Footer: API status + User profile */}
      <div className="p-4 space-y-3 border-t border-white/[0.06]">
        <div className="flex items-center gap-2 rounded-xl bg-white/[0.04] border border-white/[0.06] px-3 py-2">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta[apiState].dot}`} />
          <span className="text-[11px] font-medium text-[#B4BAC9] truncate">
            {statusMeta[apiState].label}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {getInitials(user?.full_name ?? 'SG')}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
              <p className="text-[10px] text-[#7D8596] truncate">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-[#868C98] hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F1117] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-[268px] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Frosted Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/85 backdrop-blur-md border-b border-[#E6E8EF] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] flex items-center justify-center shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#0F1117] truncate leading-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden sm:block text-[11px] text-[#868C98] truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
            {onSearchChange && (
              <div className="hidden md:flex items-center gap-2 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] focus-within:border-[#0C0D12] focus-within:bg-white px-3 py-1.5 w-60 transition">
                <Search className="w-3.5 h-3.5 text-[#868C98] shrink-0" />
                <input
                  type="text"
                  value={searchValue ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent text-xs text-[#0F1117] placeholder:text-[#868C98] focus:outline-none"
                />
              </div>
            )}
            {headerAction}
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#0C0D12] border border-white/10 px-2.5 py-1.5 flex items-center gap-1.5 shadow-float no-print">
        {[
          { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', end: false },
          { to: '/projects', icon: FolderKanban, label: 'Projects', end: false },
          ...(user?.role === 'admin'
            ? [{ to: '/admin', icon: BarChart3, label: 'Admin', end: false }]
            : []),
          { to: '/', icon: Home, label: 'Home', end: true },
        ].map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              aria-label={item.label}
              className={({ isActive }) =>
                `w-10 h-10 rounded-full flex items-center justify-center transition ${
                  isActive ? 'bg-[#C6F432] text-[#0C0D12]' : 'text-[#9AA1B2]'
                }`
              }
            >
              <Icon className="w-4 h-4" />
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
