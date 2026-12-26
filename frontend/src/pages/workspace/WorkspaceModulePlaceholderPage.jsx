import { ArrowLeft } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { WORKSPACE_MODULES } from '../../components/workspace/workspaceModules'

export function WorkspaceModulePlaceholderPage({ moduleKey }) {
  const { project } = useOutletContext()
  const mod = WORKSPACE_MODULES.find((item) => item.key === moduleKey)

  if (!mod) return null

  const Icon = mod.icon

  return (
    <Card surface="white" className="p-6 sm:p-8 flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Icon size={18} />
          </div>
          <div>
            <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
              {mod.label}
            </h2>
            <p className="text-[12px] text-[#454839]">
              Project: {project.title}
            </p>
          </div>
        </div>
        <Badge variant="neutral">Coming in Next Phase</Badge>
      </div>

      <p className="max-w-2xl text-[14px] leading-[23px] text-[#454839]">
        {mod.description} This workspace module is scheduled for implementation in
        an upcoming phase.
      </p>

      {mod.endpoint && (
        <p className="font-mono text-[12px] text-[#77796f]">
          Verified backend endpoint: {mod.endpoint}
        </p>
      )}

      <Link to={`/projects/${project.id}`}>
        <Button variant="outline" size="sm">
          <ArrowLeft size={14} />
          <span>Back to Overview</span>
        </Button>
      </Link>
    </Card>
  )
}
