import { ExternalLink, Globe } from 'lucide-react'
import { formatDateTime } from '../../utils/formatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

export function SourceReferencesCard({
  sources = [],
  searchQuery = '',
  searchProvider = 'tavily',
}) {
  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#11120f] text-[#c8ff00]">
            <Globe size={16} />
          </div>
          <div>
            <h3 className="text-[16px] font-semibold text-[#11120f]">
              Sources &amp; References
            </h3>
            {searchQuery && (
              <p className="text-[12px] text-[#454839]">
                Search query: <span className="italic">{searchQuery}</span>
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="dark-pill" className="uppercase text-[11px]">
            {searchProvider}
          </Badge>
          <span className="font-mono text-[12px] text-[#454839]">
            {sources.length} {sources.length === 1 ? 'source' : 'sources'}
          </span>
        </div>
      </div>

      {sources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-5 text-[13px] text-[#454839]">
          No external sources were returned for this report.
        </div>
      ) : (
        <ul className="divide-y divide-[#e5e7df]">
          {sources.map((src, idx) => (
            <li
              key={`${src.url}-${idx}`}
              className="py-4 first:pt-1 last:pb-1 flex flex-col gap-1.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#11120f] hover:underline underline-offset-4 break-words"
                >
                  <span>{src.title}</span>
                  <ExternalLink size={13} className="shrink-0" />
                </a>
                <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[#77796f]">
                  {src.published_date && <span>Published: {src.published_date}</span>}
                  {src.retrieved_at && (
                    <span>Retrieved: {formatDateTime(src.retrieved_at)}</span>
                  )}
                </div>
              </div>

              <p className="text-[13px] leading-[21px] text-[#454839]">
                {src.snippet}
              </p>

              <p className="truncate font-mono text-[11px] text-[#77796f]">
                {src.url}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
