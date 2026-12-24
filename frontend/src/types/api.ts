export type Role = 'user' | 'admin'

export interface HealthResponse {
  status: string
  service: string
  version: string
  environment: string
  api_prefix: string
}

export interface ReadinessResponse {
  status: string
  database: string
}

export interface RegisterRequest {
  email: string
  password: string
  full_name: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
}

export interface DemoInfoResponse {
  enabled: boolean
  email: string | null
  full_name: string | null
}

export interface UserPublicResponse {
  id: string
  email: string
  full_name: string
  role: Role
  is_active: boolean
  created_at: string
}

export type ProjectStatus =
  | 'draft'
  | 'analyzing'
  | 'validated'
  | 'in_progress'
  | 'completed'
  | 'archived'

export type ProjectSortField = 'updated_at' | 'created_at' | 'title' | 'initial_budget'
export type SortOrder = 'asc' | 'desc'

export interface ProjectCreateRequest {
  title: string
  description: string
  industry: string
  target_location: string
  target_customers: string
  initial_budget: number
  currency: string
}

export interface ProjectUpdateRequest {
  title?: string
  description?: string
  industry?: string
  target_location?: string
  target_customers?: string
  initial_budget?: number
  currency?: string
  status?: ProjectStatus
}

export interface ProjectResponse {
  id: string
  user_id: string
  title: string
  description: string
  industry: string
  target_location: string
  target_customers: string
  initial_budget: number
  currency: string
  status: ProjectStatus
  created_at: string | null
  updated_at: string | null
}

export interface ProjectListResponse {
  items: ProjectResponse[]
  total: number
  page: number
  limit: number
  pages: number
}

export interface ProjectSummary {
  id: string
  title: string
  status: string
  created_at: string | null
  updated_at: string | null
}

export interface ActivityItem {
  type: string
  entity_id: string
  title: string
  description: string
  timestamp: string | null
}

export interface RegistrationStat {
  date: string
  count: number
}

export interface UserDashboardResponse {
  total_projects: number
  projects_by_status: Record<string, number>
  recent_projects: ProjectSummary[]
  recent_activity: ActivityItem[]
  quick_access_projects: ProjectSummary[]
}

export interface AdminDashboardResponse {
  total_users: number
  active_users: number
  users_by_role: Record<string, number>
  total_projects: number
  projects_by_status: Record<string, number>
  registration_stats: RegistrationStat[]
  recent_activity: ActivityItem[]
}

export interface SourceReference {
  title: string
  url: string
  snippet: string
  retrieved_at: string
  provider: 'tavily'
}

export interface IdeaAnalysisContent {
  executive_summary: string
  problem_statement: string
  proposed_solution: string
  target_audience: string
  value_proposition: string
  strengths: string[]
  risks_and_challenges: string[]
  key_assumptions: string[]
  recommended_next_steps: string[]
  feasibility_score: number
}

export interface IdeaAnalysisResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'idea_analysis'
  model_id: string
  analysis: IdeaAnalysisContent
  created_at: string | null
  updated_at: string | null
}

export interface IdeaValidationContent {
  problem_solution_fit: string
  strengths: string[]
  weaknesses: string[]
  market_opportunities: string[]
  risks_and_challenges: string[]
  feasibility_assessment: string
  key_assumptions: string[]
  actionable_recommendations: string[]
  validation_score: number
  score_limitations: string
}

export interface IdeaValidationResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'idea_validation'
  model_id: string
  analysis: IdeaValidationContent
  created_at: string | null
  updated_at: string | null
}

export interface SwotAnalysisContent {
  strengths: string[]
  weaknesses: string[]
  opportunities: string[]
  threats: string[]
  strategic_recommendations: string[]
}

export interface SwotAnalysisResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'swot_analysis'
  model_id: string
  analysis: SwotAnalysisContent
  created_at: string | null
  updated_at: string | null
}

export interface CustomerPersona {
  name: string
  description: string
  pain_points: string[]
  goals: string[]
}

export interface MarketResearchContent {
  industry_overview: string
  target_market_and_segments: string[]
  customer_personas: CustomerPersona[]
  market_trends: string[]
  customer_needs: string[]
  market_opportunities: string[]
  preliminary_demand_assessment: string
  market_entry_recommendations: string[]
  retrieved_facts: string[]
  ai_interpretations: string[]
  assumptions_and_limitations: string[]
  cited_source_urls: string[]
  sources: SourceReference[]
}

export interface MarketResearchResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'market_research'
  model_id: string
  search_provider: string
  search_query: string
  analysis: MarketResearchContent
  created_at: string | null
  updated_at: string | null
}

export interface CompetitorProfile {
  name: string
  product_or_service: string
  target_customers: string
  main_features: string[]
  strengths: string[]
  weaknesses: string[]
  source_urls: string[]
}

export interface CompetitorAnalysisContent {
  competitors: CompetitorProfile[]
  competitive_comparison: string
  differentiation_opportunities: string[]
  recommendations: string[]
  retrieved_facts: string[]
  ai_interpretations: string[]
  assumptions_and_limitations: string[]
  sources: SourceReference[]
}

export interface CompetitorAnalysisResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'competitor_analysis'
  model_id: string
  search_provider: string
  search_query: string
  analysis: CompetitorAnalysisContent
  created_at: string | null
  updated_at: string | null
}

export interface BusinessModelCanvasContent {
  key_partners: string[]
  key_activities: string[]
  key_resources: string[]
  value_propositions: string[]
  customer_relationships: string[]
  channels: string[]
  customer_segments: string[]
  cost_structure: string[]
  revenue_streams: string[]
  assumptions_and_notes: string[]
}

export interface BusinessModelCanvasResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'business_model_canvas'
  model_id: string
  canvas: BusinessModelCanvasContent
  created_at: string | null
  updated_at: string | null
}

export interface CostItem {
  name: string
  category: string
  amount: number
}

export interface FinancialPlanRequest {
  setup_costs: CostItem[]
  monthly_fixed_expenses: CostItem[]
  variable_cost_per_unit: number
  selling_price: number
  expected_monthly_units: number
  initial_budget?: number | null
  funding_amount: number
  currency: string
  include_ai_insights: boolean
}

export interface FinancialInputsSnapshot {
  setup_costs: CostItem[]
  monthly_fixed_expenses: CostItem[]
  variable_cost_per_unit: number
  selling_price: number
  expected_monthly_units: number
  initial_budget: number
  initial_budget_source: 'request' | 'project'
  funding_amount: number
  currency: string
}

export interface FinancialCalculations {
  total_setup_costs: number
  total_monthly_fixed_expenses: number
  total_variable_expenses: number
  monthly_revenue: number
  monthly_total_expenses: number
  monthly_profit_or_loss: number
  profit_margin_percent: number | null
  contribution_margin_per_unit: number
  break_even_achievable: boolean
  break_even_units: number | null
  break_even_revenue: number | null
  break_even_note: string
  total_available_capital: number
  budget_remaining_after_setup: number
  budget_shortfall: number
}

export interface FinancialScenario {
  name: 'low' | 'medium' | 'high'
  volume_multiplier: number
  assumptions: string
  units_sold: number
  monthly_revenue: number
  total_variable_expenses: number
  monthly_total_expenses: number
  monthly_profit_or_loss: number
  profit_margin_percent: number | null
}

export interface FinancialInsights {
  summary: string
  observations: string[]
  cost_optimization_suggestions: string[]
  risks_and_caveats: string[]
  disclaimer: string
}

export interface FinancialPlanResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'financial_plan'
  currency: string
  inputs: FinancialInputsSnapshot
  calculations: FinancialCalculations
  scenarios: FinancialScenario[]
  ai_insights: FinancialInsights | null
  model_id: string | null
  disclaimer: string
  created_at: string | null
  updated_at: string | null
}

export interface BusinessPlanAIOutput {
  executive_summary: string
  problem_statement: string
  proposed_solution: string
  product_service_description: string
  target_market: string
  market_and_competitor_analysis: string
  marketing_and_sales_strategy: string
  business_model: string
  operations_plan: string
  financial_estimates_narrative: string
  risks_and_challenges: string[]
  future_growth_opportunities: string[]
  research_findings: string[]
  ai_suggestions: string[]
  assumptions_and_limitations: string[]
  cited_source_urls: string[]
}

export interface BusinessPlanFinancialSnapshot {
  source_report_id: string
  currency: string
  inputs: FinancialInputsSnapshot
  calculations: FinancialCalculations
  scenarios: FinancialScenario[]
  disclaimer: string
}

export interface BusinessPlanResponse {
  id: string
  project_id: string
  user_id: string
  report_type: 'business_plan'
  model_id: string
  sections: BusinessPlanAIOutput
  financial_snapshot: BusinessPlanFinancialSnapshot | null
  research_sources: SourceReference[]
  source_reports_used: string[]
  missing_source_reports: string[]
  disclaimer: string
  created_at: string | null
  updated_at: string | null
}
