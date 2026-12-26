import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  BarChart3,
  FolderKanban,
  Info,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  ADMIN_DAY_WINDOWS,
  ADMIN_RECENT_LIMITS,
  adminApi,
} from '../api/admin'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'
import { formatDateTime, formatStatusLabel } from '../utils/formatters'

const TABS = [
  { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
  { id: 'management', label: 'Management Scope', icon: ShieldCheck },
]

function AdminSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <Card key={n} surface="white" className="p-5 h-28" />
        ))}
      </div>
      <Card surface="white" className="p-6 h-64" />
    </div>
  )
}

function BreakdownCard({ title, data = {}, total = 0, barClass = 'bg-[#11120f]' }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1])

  return (
    <Card surface="white" className="p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-[#11120f]">{title}</h3>
        <span className="font-mono text-[12px] text-[#77796f]">
          Total: {total.toLocaleString('en-IN')}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="text-[13px] text-[#77796f]">No records available.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map(([key, count]) => {
            const pct = total > 0 ? Math.round((count / total) * 100) : 0
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#11120f]">
                    {formatStatusLabel(key)}
                  </span>
                  <span className="font-mono text-[12px] text-[#454839]">
                    {count.toLocaleString('en-IN')} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#eff1e8]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export function AdminPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [days, setDays] = useState(30)
  const [recentLimit, setRecentLimit] = useState(10)
  const [activeTab, setActiveTab] = useState('overview')
  const [reloadTick, setReloadTick] = useState(0)

  const [state, setState] = useState({
    loading: true,
    error: '',
    errorStatus: null,
    data: null,
  })

  const refreshDashboard = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: '', errorStatus: null }))
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    adminApi
      .getDashboard({ recentLimit, days })
      .then((data) => {
        if (cancelled) return
        setState({
          loading: false,
          error: '',
          errorStatus: null,
          data,
        })
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setState({
          loading: false,
          error: err?.message || 'Unable to load admin dashboard analytics.',
          errorStatus: err?.status ?? null,
          data: null,
        })
      })

    return () => {
      cancelled = true
    }
  }, [days, recentLimit, reloadTick, logout, navigate])

  const data = state.data
  const regStats = useMemo(
    () => (Array.isArray(data?.registration_stats) ? data.registration_stats : []),
    [data]
  )
  const maxRegCount = useMemo(
    () => regStats.reduce((max, item) => Math.max(max, item.count || 0), 0),
    [regStats]
  )
  const totalRegInWindow = useMemo(
    () => regStats.reduce((sum, item) => sum + (item.count || 0), 0),
    [regStats]
  )

  const activeUserPct =
    data && data.total_users > 0
      ? Math.round((data.active_users / data.total_users) * 100)
      : null

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold tracking-[-0.4px] text-[#11120f]">
              Admin Console
            </h1>
            <Badge variant="dark-pill">Admin Only</Badge>
          </div>
          <p className="mt-0.5 text-[14px] text-[#454839]">
            Platform-wide analytics from the StartupGen AI backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Registration time window"
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value))
              setState((prev) => ({ ...prev, loading: true, error: '' }))
            }}
            disabled={state.loading}
            className="rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none disabled:opacity-60"
          >
            {ADMIN_DAY_WINDOWS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Recent activity limit"
            value={recentLimit}
            onChange={(e) => {
              setRecentLimit(Number(e.target.value))
              setState((prev) => ({ ...prev, loading: true, error: '' }))
            }}
            disabled={state.loading}
            className="rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none disabled:opacity-60"
          >
            {ADMIN_RECENT_LIMITS.map((n) => (
              <option key={n} value={n}>
                {n} recent events
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            disabled={state.loading}
            onClick={refreshDashboard}
          >
            <RefreshCw size={14} className={state.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e5e7df] pb-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === id
                ? 'bg-[#11120f] text-[#c8ff00]'
                : 'bg-white border border-[#e5e7df] text-[#454839] hover:bg-[#eff1e8]'
            }`}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {state.loading && !data ? (
        <AdminSkeleton />
      ) : state.error ? (
        <Card surface="white" className="p-6 flex flex-col items-start gap-4">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertCircle size={20} />
            <h2 className="text-[18px] font-semibold">
              {state.errorStatus === 403
                ? 'Admin access denied'
                : 'Unable to load admin analytics'}
            </h2>
          </div>
          <p className="text-[14px] text-[#454839]">{state.error}</p>
          {state.errorStatus !== 403 && (
            <Button variant="dark" size="sm" onClick={refreshDashboard}>
              <RefreshCw size={14} />
              <span>Retry</span>
            </Button>
          )}
        </Card>
      ) : data && activeTab === 'overview' ? (
        <div className="flex flex-col gap-6">
          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card surface="dark" className="p-5 text-white flex flex-col gap-2">
              <div className="flex items-center justify-between text-[#d9ff75]">
                <span className="text-[12px] font-medium uppercase tracking-[0.06em]">
                  Total Users
                </span>
                <Users size={16} />
              </div>
              <p className="font-mono text-[28px] font-semibold leading-none">
                {data.total_users.toLocaleString('en-IN')}
              </p>
              <p className="text-[12px] text-[#e1e4cf]">
                Registered accounts
              </p>
            </Card>

            <Card surface="white" className="p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[#454839]">
                <span className="text-[12px] font-medium uppercase tracking-[0.06em]">
                  Active Users
                </span>
                <UserCheck size={16} />
              </div>
              <p className="font-mono text-[28px] font-semibold leading-none text-[#11120f]">
                {data.active_users.toLocaleString('en-IN')}
              </p>
              <p className="text-[12px] text-[#77796f]">
                {activeUserPct !== null ? `${activeUserPct}% of registered users` : 'No users yet'}
              </p>
            </Card>

            <Card surface="white" className="p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[#454839]">
                <span className="text-[12px] font-medium uppercase tracking-[0.06em]">
                  Startup Projects
                </span>
                <FolderKanban size={16} />
              </div>
              <p className="font-mono text-[28px] font-semibold leading-none text-[#11120f]">
                {data.total_projects.toLocaleString('en-IN')}
              </p>
              <p className="text-[12px] text-[#77796f]">
                Across all user accounts
              </p>
            </Card>

            <Card surface="white" className="p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[#454839]">
                <span className="text-[12px] font-medium uppercase tracking-[0.06em]">
                  Registrations ({days}d)
                </span>
                <Activity size={16} />
              </div>
              <p className="font-mono text-[28px] font-semibold leading-none text-[#11120f]">
                {totalRegInWindow.toLocaleString('en-IN')}
              </p>
              <p className="text-[12px] text-[#77796f]">
                UTC daily count sum
              </p>
            </Card>
          </div>

          {/* Daily Registration Trend */}
          <Card surface="white" className="p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-[#11120f]">
                  User Registration Trend
                </h2>
                <p className="text-[12px] text-[#77796f]">
                  Daily registrations in UTC for the last {days} days.
                </p>
              </div>
              <Badge variant="neutral" className="font-mono text-[11px]">
                {regStats.length} active {regStats.length === 1 ? 'day' : 'days'}
              </Badge>
            </div>

            {regStats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-6 text-center text-[13px] text-[#77796f]">
                No user registrations recorded in the last {days} days.
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="flex items-end gap-2 min-w-max h-40 pt-4 px-1">
                  {regStats.map((point) => {
                    const heightPct =
                      maxRegCount > 0
                        ? Math.max(8, Math.round((point.count / maxRegCount) * 100))
                        : 8
                    return (
                      <div
                        key={point.date}
                        className="flex flex-col items-center gap-1.5 w-12 shrink-0"
                        title={`${point.date}: ${point.count}`}
                      >
                        <span className="font-mono text-[11px] text-[#454839]">
                          {point.count}
                        </span>
                        <div className="w-7 h-24 rounded-t-md bg-[#eff1e8] flex items-end overflow-hidden">
                          <div
                            className="w-full rounded-t-md bg-[#11120f] border-t-4 border-[#c8ff00]"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-[#77796f]">
                          {point.date.slice(5)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </Card>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <BreakdownCard
              title="Users by Role"
              data={data.users_by_role}
              total={data.total_users}
              barClass="bg-[#11120f]"
            />
            <BreakdownCard
              title="Projects by Status"
              data={data.projects_by_status}
              total={data.total_projects}
              barClass="bg-[#20221c]"
            />
          </div>

          {/* Recent Platform Activity */}
          <Card surface="white" className="p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#11120f]">
                Recent Platform Activity
              </h2>
              <span className="font-mono text-[12px] text-[#77796f]">
                Showing up to {recentLimit}
              </span>
            </div>

            {!data.recent_activity || data.recent_activity.length === 0 ? (
              <p className="text-[13px] text-[#77796f]">
                No recent platform activity recorded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#e5e7df] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#77796f]">
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Event</th>
                      <th className="py-2.5 pr-4">Details</th>
                      <th className="py-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7df] text-[13px]">
                    {data.recent_activity.map((ev, idx) => (
                      <tr key={`${ev.entity_id}-${idx}`}>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <Badge variant="neutral" className="text-[10px]">
                            {formatStatusLabel(ev.type)}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 font-medium text-[#11120f]">
                          {ev.title}
                        </td>
                        <td className="py-3 pr-4 text-[#454839]">
                          {ev.description}
                        </td>
                        <td className="py-3 whitespace-nowrap font-mono text-[12px] text-[#77796f]">
                          {formatDateTime(ev.timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : data && activeTab === 'management' ? (
        <div className="flex flex-col gap-5">
          <Card surface="white" className="p-5 sm:p-6 flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#11120f] text-[#c8ff00]">
              <Info size={18} />
            </div>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[16px] font-semibold text-[#11120f]">
                Backend Management Scope
              </h2>
              <p className="text-[14px] leading-[22px] text-[#454839]">
                The current StartupGen AI backend implements{' '}
                <code className="rounded bg-[#eff1e8] px-1.5 py-0.5 font-mono text-[12px]">
                  GET /api/v1/admin/dashboard
                </code>{' '}
                for read-only platform analytics. Dedicated admin endpoints for
                paginated user listing, role changes, account suspension/deletion,
                and cross-account project management are not currently implemented
                in the backend.
              </p>
              <p className="text-[13px] text-[#77796f]">
                To avoid exposing unauthorized data or simulating actions, those
                controls are intentionally disabled until matching backend APIs are
                added.
              </p>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <BreakdownCard
              title="Registered Users Summary"
              data={data.users_by_role}
              total={data.total_users}
              barClass="bg-[#11120f]"
            />
            <BreakdownCard
              title="Platform Projects Summary"
              data={data.projects_by_status}
              total={data.total_projects}
              barClass="bg-[#20221c]"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
