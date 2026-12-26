import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/routing/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell }))
)
const ProjectWorkspaceLayout = lazy(() =>
  import('./components/workspace/ProjectWorkspaceLayout').then((m) => ({
    default: m.ProjectWorkspaceLayout,
  }))
)

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
)
const MentorPage = lazy(() =>
  import('./pages/MentorPage').then((m) => ({ default: m.MentorPage }))
)
const ComparisonsPage = lazy(() =>
  import('./pages/ComparisonsPage').then((m) => ({ default: m.ComparisonsPage }))
)
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
)

const ProjectOverviewPage = lazy(() =>
  import('./pages/workspace/ProjectOverviewPage').then((m) => ({
    default: m.ProjectOverviewPage,
  }))
)
const IdeaAnalysisPage = lazy(() =>
  import('./pages/workspace/IdeaAnalysisPage').then((m) => ({
    default: m.IdeaAnalysisPage,
  }))
)
const IdeaValidationPage = lazy(() =>
  import('./pages/workspace/IdeaValidationPage').then((m) => ({
    default: m.IdeaValidationPage,
  }))
)
const MarketResearchPage = lazy(() =>
  import('./pages/workspace/MarketResearchPage').then((m) => ({
    default: m.MarketResearchPage,
  }))
)
const CompetitorAnalysisPage = lazy(() =>
  import('./pages/workspace/CompetitorAnalysisPage').then((m) => ({
    default: m.CompetitorAnalysisPage,
  }))
)
const SwotAnalysisPage = lazy(() =>
  import('./pages/workspace/SwotAnalysisPage').then((m) => ({
    default: m.SwotAnalysisPage,
  }))
)
const BusinessModelCanvasPage = lazy(() =>
  import('./pages/workspace/BusinessModelCanvasPage').then((m) => ({
    default: m.BusinessModelCanvasPage,
  }))
)
const FinancialPlanningPage = lazy(() =>
  import('./pages/workspace/FinancialPlanningPage').then((m) => ({
    default: m.FinancialPlanningPage,
  }))
)
const BusinessPlanPage = lazy(() =>
  import('./pages/workspace/BusinessPlanPage').then((m) => ({
    default: m.BusinessPlanPage,
  }))
)
const PitchDeckPage = lazy(() =>
  import('./pages/workspace/PitchDeckPage').then((m) => ({
    default: m.PitchDeckPage,
  }))
)
const MilestonesPage = lazy(() =>
  import('./pages/workspace/MilestonesPage').then((m) => ({
    default: m.MilestonesPage,
  }))
)
const ReportsPage = lazy(() =>
  import('./pages/workspace/ReportsPage').then((m) => ({
    default: m.ReportsPage,
  }))
)

function RouteFallback() {
  return (
    <div
      className="min-h-[60vh] w-full flex items-center justify-center bg-[#f7f8f3] p-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 rounded-xl border border-[#e5e7df] bg-white px-5 py-3.5 text-[14px] font-medium text-[#11120f]">
        <span className="h-2.5 w-2.5 rounded-full bg-[#c8ff00] ring-2 ring-[#11120f] animate-pulse" />
        <span>Loading workspace...</span>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/projects" element={<ProjectsPage />} />

                <Route
                  path="/projects/:projectId"
                  element={<ProjectWorkspaceLayout />}
                >
                  <Route index element={<ProjectOverviewPage />} />
                  <Route path="idea-analysis" element={<IdeaAnalysisPage />} />
                  <Route path="idea-validation" element={<IdeaValidationPage />} />
                  <Route path="market-research" element={<MarketResearchPage />} />
                  <Route
                    path="competitor-analysis"
                    element={<CompetitorAnalysisPage />}
                  />
                  <Route path="swot-analysis" element={<SwotAnalysisPage />} />
                  <Route path="canvas" element={<BusinessModelCanvasPage />} />
                  <Route
                    path="financial-planning"
                    element={<FinancialPlanningPage />}
                  />
                  <Route path="business-plan" element={<BusinessPlanPage />} />
                  <Route path="pitch-deck" element={<PitchDeckPage />} />
                  <Route path="milestones" element={<MilestonesPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                </Route>

                <Route path="/mentor" element={<MentorPage />} />
                <Route path="/comparisons" element={<ComparisonsPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute requireAdmin />}>
              <Route element={<AppShell />}>
                <Route path="/admin" element={<AdminPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
