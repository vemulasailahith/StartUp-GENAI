import {
  FolderKanban,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { Badge } from '../ui/Badge'
import { BrandMark } from '../ui/BrandMark'

const BASE_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/mentor', label: 'AI Mentor', icon: MessageSquareText },
  { to: '/comparisons', label: 'Compare Ideas', icon: GitCompare },
]

function SidebarNav({ items, onNavigate }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Workspace navigation">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
              isActive
                ? 'bg-[#c8ff00] text-[#11120f]'
                : 'text-[#e1e4cf] hover:bg-[#20221c] hover:text-white'
            }`
          }
        >
          <Icon size={18} strokeWidth={1.9} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navItems = isAdmin
    ? [
        ...BASE_NAV_ITEMS,
        { to: '/admin', label: 'Admin Console', icon: ShieldCheck },
      ]
    : BASE_NAV_ITEMS

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-[#f7f8f3] text-[#11120f] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#11120f] border-r border-[#20221c] px-4 py-5 justify-between">
        <div className="flex flex-col gap-8">
          <Link to="/" className="px-2 focus:outline-none">
            <BrandMark lightText />
          </Link>

          <div className="flex flex-col gap-2">
            <p className="px-3.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#77796f]">
              Venture Workspace
            </p>
            <SidebarNav items={navItems} />
          </div>
        </div>

        <div className="border-t border-[#20221c] pt-4 flex flex-col gap-3">
          {user && (
            <div className="rounded-lg bg-[#20221c] border border-[#454839] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[13px] font-medium text-white">
                  {user.full_name}
                </p>
                <Badge variant="dark-pill" className="px-2 py-0.5 text-[11px]">
                  {user.role}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-[12px] text-[#e1e4cf]">
                {user.email}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2.5 rounded-lg px-3.5 py-2 text-[13px] font-medium text-[#e1e4cf] hover:bg-[#20221c] hover:text-white transition-colors cursor-pointer"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 flex h-16 items-center justify-between bg-[#11120f] border-b border-[#20221c] px-4">
        <Link to="/" className="focus:outline-none">
          <BrandMark lightText size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center justify-center rounded-lg border border-[#454839] bg-[#20221c] p-2 text-white hover:bg-[#2a2d25] cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-[#11120f] border-r border-[#20221c] px-4 py-5">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between px-1">
                <Link to="/" onClick={() => setMobileOpen(false)}>
                  <BrandMark lightText size="sm" />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-[#e1e4cf] hover:bg-[#20221c] hover:text-white cursor-pointer"
                  aria-label="Close navigation menu"
                >
                  <X size={20} />
                </button>
              </div>
              <SidebarNav
                items={navItems}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>

            <div className="border-t border-[#20221c] pt-4 flex flex-col gap-3">
              {user && (
                <div className="rounded-lg bg-[#20221c] border border-[#454839] p-3">
                  <p className="truncate text-[13px] font-medium text-white">
                    {user.full_name}
                  </p>
                  <p className="truncate text-[12px] text-[#e1e4cf]">
                    {user.email}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2.5 rounded-lg px-3.5 py-2 text-[13px] font-medium text-[#e1e4cf] hover:bg-[#20221c] hover:text-white cursor-pointer"
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <div className="hidden lg:flex h-16 items-center justify-between border-b border-[#e5e7df] bg-white px-8">
          <div className="text-[13px] font-medium text-[#454839]">
            StartupGen AI Venture Workspace
          </div>
          {user && (
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-[#454839]">{user.email}</span>
              <Badge variant="neutral" className="capitalize">
                {user.role}
              </Badge>
            </div>
          )}
        </div>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
