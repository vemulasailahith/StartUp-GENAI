import { Activity, FolderKanban, Shield, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { SlimBarChart } from '../components/Charts'
import { ErrorBanner, LoadingCard } from '../components/UiPrimitives'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { formatRelative, getStatusMeta } from '../lib/format'
import type { AdminDashboardResponse } from '../types/api'

export function AdminDashboardPage() {
  const { user } = useAuth()
  const [days, setDays] = useState(30)
  const [data, setData] = useState<AdminDashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setData(await api.adminDashboard(days, 10))
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load admin analytics.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [days])

  const regBars = useMemo(() => {
    const stats = data?.registration_stats ?? []
    const slice = stats.slice(-10)
    const maxVal = Math.max(...slice.map((s) => s.count), 0)
    return slice.map((s) => ({
      label: s.date.slice(5),
      value: s.count,
      hint: s.date,
      highlight: s.count === maxVal && maxVal > 0,
    }))
  }, [data])

  const statusBars = useMemo(() => {
    const entries = Object.entries(data?.projects_by_status ?? {})
    const maxVal = Math.max(...entries.map(([, v]) => v), 0)
    return entries.map(([k, v]) => ({
      label: getStatusMeta(k).label,
      value: v,
      hint: `${v} projects`,
      highlight: v === maxVal && maxVal > 0,
    }))
  }, [data])

  if (user?.role !== 'admin') {
    return (
      <WorkspaceLayout title="Admin Analytics">
        <ErrorBanner message="Admin access is required to view platform-wide analytics." />
      </WorkspaceLayout>
    )
  }

  return (
    <WorkspaceLayout
      title="Platform Admin Analytics"
      headerAction={
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-full border border-[#E6E8EE] bg-white px-4 py-2 text-xs font-medium shadow-card"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 365 days</option>
        </select>
      }
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading || !data ? (
        <LoadingCard label="Loading platform analytics..." />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total users', value: data.total_users, icon: Users, tint: 'bg-[#EEEAFD] text-[#6E56CF]' },
              { label: 'Active users', value: data.active_users, icon: Activity, tint: 'bg-[#ECFAD4] text-[#4F7F0F]' },
              { label: 'Total projects', value: data.total_projects, icon: FolderKanban, tint: 'bg-[#FDECE6] text-[#DE6B47]' },
              { label: 'Admin accounts', value: data.users_by_role.admin ?? 0, icon: Shield, tint: 'bg-[#FDF3DF] text-[#B97A18]' },
            ].map((stat) => {
              const Icon = stat.icon
              return (
                <div
                  key={stat.label}
                  className="rounded-3xl bg-white border border-[#E6E8EE] p-5 shadow-card"
                >
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-3 ${stat.tint}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-[#8A90A2]">{stat.label}</p>
                  <p className="text-3xl font-bold text-[#111318] mt-1">{stat.value}</p>
                </div>
              )
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white border border-[#E6E8EE] p-6 shadow-card">
              <h3 className="text-base font-semibold text-[#111318]">Daily Registrations</h3>
              <p className="text-xs text-[#8A90A2] mb-2">Most recent {regBars.length} active days</p>
              {regBars.length === 0 ? (
                <p className="text-xs text-[#8A90A2] py-12 text-center">No registration data.</p>
              ) : (
                <SlimBarChart data={regBars} height={180} valueFormatter={(v) => `${v} signups`} />
              )}
            </div>

            <div className="rounded-3xl bg-white border border-[#E6E8EE] p-6 shadow-card">
              <h3 className="text-base font-semibold text-[#111318]">Projects by Lifecycle</h3>
              <p className="text-xs text-[#8A90A2] mb-2">Distribution across the platform</p>
              {statusBars.length === 0 ? (
                <p className="text-xs text-[#8A90A2] py-12 text-center">No projects yet.</p>
              ) : (
                <SlimBarChart data={statusBars} height={180} valueFormatter={(v) => `${v} projects`} />
              )}
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#E6E8EE] p-6 shadow-card">
            <h3 className="text-base font-semibold text-[#111318] mb-4">Platform Activity</h3>
            {data.recent_activity.length === 0 ? (
              <p className="text-xs text-[#8A90A2]">No activity yet.</p>
            ) : (
              <div className="divide-y divide-[#F0F2F6]">
                {data.recent_activity.map((item, i) => (
                  <div key={`${item.entity_id}-${i}`} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111318] truncate">{item.title}</p>
                      <p className="text-xs text-[#8A90A2] truncate">{item.description}</p>
                    </div>
                    <span className="text-xs text-[#8A90A2] shrink-0">
                      {formatRelative(item.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </WorkspaceLayout>
  )
}
