import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'

export function ProtectedRoute({ requireAdmin = false }) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f7f8f3] flex items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-[#e5e7df] bg-white px-5 py-3.5 text-[14px] font-medium text-[#11120f]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#c8ff00] ring-2 ring-[#11120f] animate-pulse" />
          <span>Verifying session...</span>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
