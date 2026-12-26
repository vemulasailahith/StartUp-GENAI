import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'

export function WorkspacePlaceholderPage({ title, description, endpointHint }) {
  const { user } = useAuth()

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
            StartupGen AI Workspace
          </p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.4px] text-[#11120f]">
            {title}
          </h1>
        </div>
        <Badge variant="dark-lime">Phase 15 Shell Ready</Badge>
      </div>

      <Card surface="white" className="p-6 flex flex-col gap-3">
        <p className="text-[15px] leading-6 text-[#11120f]">{description}</p>
        {user && (
          <p className="text-[13px] text-[#454839]">
            Signed in as <span className="font-medium text-[#11120f]">{user.full_name}</span>{' '}
            ({user.email}) · Role:{' '}
            <span className="font-mono text-[#11120f]">{user.role}</span>
          </p>
        )}
        {endpointHint && (
          <p className="font-mono text-[12px] text-[#77796f]">
            Target API: {endpointHint}
          </p>
        )}
      </Card>
    </div>
  )
}
