import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { ProtectedRoute } from './components/routing/ProtectedRoute'
import { ProjectWorkspaceLayout } from './components/workspace/ProjectWorkspaceLayout'
import { WORKSPACE_MODULES } from './components/workspace/workspaceModules'
import { AuthProvider } from './context/AuthContext'
import { AdminPage } from './pages/AdminPage'
import { ComparisonsPage } from './pages/ComparisonsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { MentorPage } from './pages/MentorPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { RegisterPage } from './pages/RegisterPage'
import { BusinessModelCanvasPage } from './pages/workspace/BusinessModelCanvasPage'
import { BusinessPlanPage } from './pages/workspace/BusinessPlanPage'
import { CompetitorAnalysisPage } from './pages/workspace/CompetitorAnalysisPage'
import { FinancialPlanningPage } from './pages/workspace/FinancialPlanningPage'
import { IdeaAnalysisPage } from './pages/workspace/IdeaAnalysisPage'
import { IdeaValidationPage } from './pages/workspace/IdeaValidationPage'
import { MarketResearchPage } from './pages/workspace/MarketResearchPage'
import { MilestonesPage } from './pages/workspace/MilestonesPage'
import { PitchDeckPage } from './pages/workspace/PitchDeckPage'
import { ProjectOverviewPage } from './pages/workspace/ProjectOverviewPage'
import { ReportsPage } from './pages/workspace/ReportsPage'
import { SwotAnalysisPage } from './pages/workspace/SwotAnalysisPage'
import { WorkspaceModulePlaceholderPage } from './pages/workspace/WorkspaceModulePlaceholderPage'

export default function App() {
  const placeholderModules = WORKSPACE_MODULES.filter(
    (mod) =>
      mod.path !== '' &&
      mod.path !== 'idea-analysis' &&
      mod.path !== 'idea-validation' &&
      mod.path !== 'market-research' &&
      mod.path !== 'competitor-analysis' &&
      mod.path !== 'swot-analysis' &&
      mod.path !== 'canvas' &&
      mod.path !== 'financial-planning' &&
      mod.path !== 'business-plan' &&
      mod.path !== 'pitch-deck' &&
      mod.path !== 'milestones' &&
      mod.path !== 'reports'
  )

  return (
    <BrowserRouter>
      <AuthProvider>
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
                {placeholderModules.map((mod) => (
                  <Route
                    key={mod.key}
                    path={mod.path}
                    element={
                      <WorkspaceModulePlaceholderPage moduleKey={mod.key} />
                    }
                  />
                ))}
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
      </AuthProvider>
    </BrowserRouter>
  )
}
