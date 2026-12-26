import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Bot,
  FolderKanban,
  History,
  MessageSquarePlus,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  MAX_CONVERSATION_MESSAGES,
  MAX_MENTOR_MESSAGE_LENGTH,
  MENTOR_TOPICS,
  mentorApi,
} from '../api/mentor'
import { projectsApi } from '../api/projects'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'
import { formatDateTime } from '../utils/formatters'

const EXAMPLE_QUESTIONS = [
  {
    topic: 'general',
    label: 'Validate my value proposition',
    prompt:
      'How should I structure 10 customer discovery interviews to validate my core startup problem before building?',
  },
  {
    topic: 'business_model',
    label: 'Compare pricing models',
    prompt:
      'What are the pros and cons of tiered SaaS pricing versus usage-based pricing for early B2B customers?',
  },
  {
    topic: 'funding',
    label: 'Explain unit economics',
    prompt:
      'Explain CAC, LTV, and break-even runway in simple terms for a pre-seed founder.',
  },
  {
    topic: 'roadmap',
    label: 'Plan 90-day MVP milestones',
    prompt:
      'Help me break down a realistic 90-day MVP launch roadmap with measurable milestones.',
  },
]

function renderInlineFormatting(text, keyPrefix) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g)
  return parts.map((part, idx) => {
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-[#eff1e8] px-1.5 py-0.5 font-mono text-[12px] text-[#11120f]"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={`${keyPrefix}-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 break-all"
        >
          {part}
        </a>
      )
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>
  })
}

function SafeMessageContent({ content, isUser }) {
  const lines = String(content || '').split(/\r?\n/)
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.trim().startsWith('```')) {
      const codeLines = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      i += 1
      blocks.push({ type: 'code', content: codeLines.join('\n') })
      continue
    }

    if (/^#{1,3}\s+/.test(line.trim())) {
      const clean = line.trim().replace(/^#{1,3}\s+/, '')
      blocks.push({ type: 'heading', content: clean })
      i += 1
      continue
    }

    if (/^[-*]\s+/.test(line.trim()) || /^\d+\.\s+/.test(line.trim())) {
      const listItems = []
      while (
        i < lines.length &&
        (/^[-*]\s+/.test(lines[i].trim()) || /^\d+\.\s+/.test(lines[i].trim()))
      ) {
        listItems.push(
          lines[i].trim().replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '')
        )
        i += 1
      }
      blocks.push({ type: 'list', items: listItems })
      continue
    }

    if (!line.trim()) {
      i += 1
      continue
    }

    const paraLines = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i])
      i += 1
    }
    blocks.push({ type: 'paragraph', content: paraLines.join(' ') })
  }

  return (
    <div className="flex flex-col gap-2.5 text-[14px] leading-[22px]">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className={`overflow-x-auto rounded-lg p-3 font-mono text-[12px] leading-[18px] ${
                isUser
                  ? 'bg-[#20221c] text-[#e1e4cf]'
                  : 'bg-[#11120f] text-[#e1e4cf]'
              }`}
            >
              <code>{block.content}</code>
            </pre>
          )
        }
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className={`text-[14px] font-semibold ${
                isUser ? 'text-white' : 'text-[#11120f]'
              }`}
            >
              {renderInlineFormatting(block.content, `h-${idx}`)}
            </h4>
          )
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="flex flex-col gap-1.5 pl-1">
              {block.items.map((item, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2">
                  <span
                    className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                      isUser ? 'bg-[#c8ff00]' : 'bg-[#11120f]'
                    }`}
                  />
                  <span className="break-words">
                    {renderInlineFormatting(item, `l-${idx}-${lIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={idx} className="break-words">
            {renderInlineFormatting(block.content, `p-${idx}`)}
          </p>
        )
      })}
    </div>
  )
}

function getTopicLabel(topic) {
  return MENTOR_TOPICS.find((t) => t.value === topic)?.label || 'General Strategy'
}

export function MentorPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [projects, setProjects] = useState([])
  const [conversations, setConversations] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [sidebarFilterProject, setSidebarFilterProject] = useState('')

  const [activeConversationId, setActiveConversationId] = useState(null)
  const [activeConversation, setActiveConversation] = useState(null)
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadError, setThreadError] = useState('')

  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [selectedTopic, setSelectedTopic] = useState('general')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const activeRequestIdRef = useRef(null)
  const messagesEndRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const shouldAutoScrollRef = useRef(true)

  const projectMap = useMemo(() => {
    const map = new Map()
    projects.forEach((p) => map.set(p.id, p))
    return map
  }, [projects])

  const loadConversations = useCallback(
    async (projectFilter = sidebarFilterProject) => {
      setListLoading(true)
      setListError('')
      try {
        const data = await mentorApi.listConversations({
          projectId: projectFilter,
          page: 1,
          limit: 30,
        })
        setConversations(Array.isArray(data?.items) ? data.items : [])
      } catch (err) {
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setListError(err?.message || 'Unable to load mentor conversations.')
      } finally {
        setListLoading(false)
      }
    },
    [sidebarFilterProject, logout, navigate]
  )

  useEffect(() => {
    let cancelled = false

    projectsApi
      .list({ page: 1, limit: 50, sortBy: 'updated_at', sortOrder: 'desc' })
      .then((data) => {
        if (!cancelled) {
          setProjects(Array.isArray(data?.items) ? data.items : [])
        }
      })
      .catch(() => {})

    mentorApi
      .listConversations({ projectId: '', page: 1, limit: 30 })
      .then((data) => {
        if (cancelled) return
        setConversations(Array.isArray(data?.items) ? data.items : [])
        setListLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setListError(err?.message || 'Unable to load mentor conversations.')
        setListLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate])

  useEffect(() => {
    if (!shouldAutoScrollRef.current) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeConversation?.messages?.length, sending])

  function handleMessagesScroll() {
    const el = messagesContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    shouldAutoScrollRef.current = distanceFromBottom < 80
  }

  async function handleSelectConversation(convId) {
    activeRequestIdRef.current = convId
    setActiveConversationId(convId)
    setActiveConversation(null)
    setThreadLoading(true)
    setThreadError('')
    setSendError('')
    setMobileDrawerOpen(false)
    shouldAutoScrollRef.current = true

    try {
      const data = await mentorApi.getConversation(convId)
      if (activeRequestIdRef.current !== convId) return
      setActiveConversation(data)
      setSelectedTopic(data?.topic || 'general')
    } catch (err) {
      if (activeRequestIdRef.current !== convId) return
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setThreadError(err?.message || 'Unable to load conversation.')
    } finally {
      if (activeRequestIdRef.current === convId) {
        setThreadLoading(false)
      }
    }
  }

  function handleStartNewChat() {
    activeRequestIdRef.current = null
    setActiveConversationId(null)
    setActiveConversation(null)
    setThreadError('')
    setSendError('')
    setMobileDrawerOpen(false)
  }

  async function handleSend(overrideMessage = null) {
    const text = (overrideMessage !== null ? overrideMessage : draft).trim()
    if (!text || sending) return
    if (text.length > MAX_MENTOR_MESSAGE_LENGTH) {
      setSendError(
        `Message cannot exceed ${MAX_MENTOR_MESSAGE_LENGTH} characters.`
      )
      return
    }
    if (
      activeConversation &&
      activeConversation.message_count >= MAX_CONVERSATION_MESSAGES
    ) {
      setSendError(
        `This conversation reached the ${MAX_CONVERSATION_MESSAGES}-message limit. Start a new conversation to continue.`
      )
      return
    }

    setSending(true)
    setSendError('')
    shouldAutoScrollRef.current = true

    try {
      if (!activeConversationId) {
        const payload = {
          message: text,
          topic: selectedTopic || 'general',
        }
        if (selectedProjectId) {
          payload.project_id = selectedProjectId
        }
        const created = await mentorApi.createConversation(payload)
        activeRequestIdRef.current = created.id
        setActiveConversationId(created.id)
        setActiveConversation(created)
        setDraft('')
        await loadConversations(sidebarFilterProject)
      } else {
        const convId = activeConversationId
        const turn = await mentorApi.sendMessage(convId, {
          message: text,
          topic: selectedTopic || 'general',
        })
        if (activeRequestIdRef.current !== convId) return
        setActiveConversation((prev) => {
          if (!prev || prev.id !== convId) return prev
          return {
            ...prev,
            messages: [
              ...(prev.messages || []),
              turn.user_message,
              turn.assistant_message,
            ],
            message_count: turn.message_count,
            model_id: turn.model_id,
            version: turn.version,
            updated_at: turn.updated_at,
          }
        })
        setDraft('')
        await loadConversations(sidebarFilterProject)
      }
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote =
        err?.status === 429 && err?.retryAfter
          ? ` Retry after ${err.retryAfter}s.`
          : ''
      setSendError(`${err?.message || 'Failed to send message.'}${retryNote}`)
    } finally {
      setSending(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    const targetId = deleteTarget.id
    try {
      await mentorApi.deleteConversation(targetId)
      setDeleteTarget(null)
      if (activeConversationId === targetId) {
        handleStartNewChat()
      }
      await loadConversations(sidebarFilterProject)
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setSendError(err?.message || 'Unable to delete conversation.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  function handleComposerKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const activeLinkedProject = activeConversation
    ? activeConversation.project_id
      ? projectMap.get(activeConversation.project_id)
      : null
    : selectedProjectId
      ? projectMap.get(selectedProjectId)
      : null

  const atMessageLimit =
    Boolean(activeConversation) &&
    activeConversation.message_count >= MAX_CONVERSATION_MESSAGES

  const sidebarContent = (
    <div className="flex flex-col h-full gap-3">
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" className="w-full" onClick={handleStartNewChat}>
          <MessageSquarePlus size={15} />
          <span>New Conversation</span>
        </Button>
      </div>

      <div>
        <select
          aria-label="Filter conversations by project"
          value={sidebarFilterProject}
          onChange={(e) => {
            const next = e.target.value
            setSidebarFilterProject(next)
            loadConversations(next)
          }}
          className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3 py-2 text-[12px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
        >
          <option value="">All Conversations</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              Project: {p.title}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-0.5">
        {listLoading ? (
          <div className="flex flex-col gap-2 animate-pulse">
            <div className="h-16 rounded-xl bg-[#eff1e8]" />
            <div className="h-16 rounded-xl bg-[#eff1e8]" />
          </div>
        ) : listError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800 flex flex-col gap-2">
            <span>{listError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadConversations(sidebarFilterProject)}
            >
              Retry
            </Button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-4 text-center text-[12px] text-[#77796f]">
            No saved conversations yet. Start asking your AI Mentor below.
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = activeConversationId === conv.id
            const linkedProj = conv.project_id
              ? projectMap.get(conv.project_id)
              : null

            return (
              <div
                key={conv.id}
                className={`group rounded-xl border p-3 transition-colors ${
                  isActive
                    ? 'border-[#11120f] bg-[#11120f] text-white'
                    : 'border-[#e5e7df] bg-white hover:bg-[#f7f8f3] text-[#11120f]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-[13px] font-semibold truncate">
                      {conv.title}
                    </p>
                    {conv.last_message_preview && (
                      <p
                        className={`mt-1 text-[11px] line-clamp-2 ${
                          isActive ? 'text-[#e1e4cf]' : 'text-[#454839]'
                        }`}
                      >
                        {conv.last_message_preview}
                      </p>
                    )}
                    <div
                      className={`mt-2 flex flex-wrap items-center gap-2 text-[10px] font-mono ${
                        isActive ? 'text-[#d9ff75]' : 'text-[#77796f]'
                      }`}
                    >
                      <span>{conv.message_count} msgs</span>
                      <span>·</span>
                      <span>{linkedProj ? linkedProj.title : 'General'}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Delete conversation ${conv.title}`}
                    onClick={() => setDeleteTarget(conv)}
                    className={`rounded-lg p-1.5 shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#e1e4cf] hover:bg-[#20221c] hover:text-white'
                        : 'text-[#77796f] hover:bg-red-50 hover:text-red-700'
                    }`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-5 animate-fade-up">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[24px] font-semibold tracking-[-0.4px] text-[#11120f]">
              AI Startup Mentor
            </h1>
            <Badge variant="lime">Context-Aware</Badge>
          </div>
          <p className="mt-0.5 text-[14px] text-[#454839]">
            Ask general entrepreneurship questions or link a startup project for tailored guidance.
          </p>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileDrawerOpen(true)}
          >
            <History size={15} />
            <span>History ({conversations.length})</span>
          </Button>
          <Button size="sm" onClick={handleStartNewChat}>
            <MessageSquarePlus size={15} />
            <span>New Chat</span>
          </Button>
        </div>
      </div>

      {/* Main Integrated Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Desktop Conversation Sidebar */}
        <Card
          surface="white"
          className="hidden lg:flex lg:col-span-4 xl:col-span-3 p-4 flex-col h-[calc(100vh-210px)] min-h-[520px]"
        >
          {sidebarContent}
        </Card>

        {/* Main Chat Area */}
        <Card
          surface="white"
          className="lg:col-span-8 xl:col-span-9 flex flex-col h-[calc(100vh-210px)] min-h-[520px] overflow-hidden"
        >
          {/* Context & Topic Bar */}
          <div className="border-b border-[#e5e7df] bg-[#f7f8f3] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {!activeConversationId ? (
                <div className="flex items-center gap-2">
                  <FolderKanban size={15} className="text-[#454839]" />
                  <select
                    aria-label="Select project context"
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    disabled={sending}
                    className="rounded-lg border border-[#e5e7df] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#11120f] focus:border-[#11120f] focus:outline-none"
                  >
                    <option value="">General Startup Advice (No Project)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        Project: {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="dark-pill">
                    {activeLinkedProject
                      ? `Project: ${activeLinkedProject.title}`
                      : 'General Startup Advice'}
                  </Badge>
                  {activeConversation?.model_id && (
                    <Badge variant="neutral" className="font-mono text-[11px]">
                      {activeConversation.model_id}
                    </Badge>
                  )}
                  <span className="font-mono text-[11px] text-[#77796f]">
                    {activeConversation?.message_count || 0} /{' '}
                    {MAX_CONVERSATION_MESSAGES} messages
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="mentor-topic-select"
                className="text-[12px] font-medium text-[#454839]"
              >
                Topic:
              </label>
              <select
                id="mentor-topic-select"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                disabled={sending}
                className="rounded-lg border border-[#e5e7df] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#11120f] focus:border-[#11120f] focus:outline-none"
              >
                {MENTOR_TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Messages Viewport */}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4 bg-[#f7f8f3]/50"
          >
            {threadLoading ? (
              <div className="flex flex-col gap-3 animate-pulse">
                <div className="h-16 w-2/3 self-end rounded-2xl bg-[#eff1e8]" />
                <div className="h-28 w-3/4 rounded-2xl bg-[#eff1e8]" />
              </div>
            ) : threadError ? (
              <div className="m-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-5 text-center flex flex-col items-center gap-3">
                <AlertCircle size={22} className="text-red-700" />
                <p className="text-[14px] text-red-800">{threadError}</p>
                <Button
                  variant="dark"
                  size="sm"
                  onClick={() => handleSelectConversation(activeConversationId)}
                >
                  <RefreshCw size={14} />
                  <span>Retry</span>
                </Button>
              </div>
            ) : !activeConversation ? (
              <div className="m-auto max-w-2xl w-full flex flex-col items-center text-center gap-5 py-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#11120f] text-[#c8ff00]">
                  <MessageSquareText size={22} />
                </div>
                <div>
                  <h2 className="text-[18px] font-semibold text-[#11120f]">
                    Start a mentor conversation
                  </h2>
                  <p className="mt-1 text-[14px] text-[#454839]">
                    {selectedProjectId && activeLinkedProject
                      ? `Context locked to ${activeLinkedProject.title} (${getTopicLabel(selectedTopic)}).`
                      : `General startup guidance (${getTopicLabel(selectedTopic)}). Select a project above for venture-specific advice.`}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
                  {EXAMPLE_QUESTIONS.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setSelectedTopic(q.topic)
                        setDraft(q.prompt)
                      }}
                      className="rounded-xl border border-[#e5e7df] bg-white p-3.5 hover:border-[#11120f] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#11120f]">
                        <Sparkles size={13} />
                        <span>{q.label}</span>
                      </div>
                      <p className="mt-1 text-[12px] leading-[18px] text-[#454839] line-clamp-2">
                        {q.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {(activeConversation.messages || []).map((msg, idx) => {
                  const isUser = msg.role === 'user'
                  return (
                    <div
                      key={`${idx}-${msg.role}`}
                      className={`flex flex-col gap-1 max-w-[92%] sm:max-w-[82%] ${
                        isUser ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-[#77796f] px-1">
                        {isUser ? <User size={12} /> : <Bot size={12} />}
                        <span className="font-semibold text-[#454839]">
                          {isUser ? 'You' : 'AI Mentor'}
                        </span>
                        {msg.created_at && (
                          <span>{formatDateTime(msg.created_at)}</span>
                        )}
                      </div>

                      <div
                        className={`rounded-2xl px-4 py-3 ${
                          isUser
                            ? 'bg-[#11120f] text-white'
                            : 'bg-white border border-[#e5e7df] text-[#11120f]'
                        }`}
                      >
                        <SafeMessageContent
                          content={msg.content}
                          isUser={isUser}
                        />
                      </div>
                    </div>
                  )
                })}

                {sending && (
                  <div className="self-start flex items-center gap-2.5 rounded-2xl border border-[#e5e7df] bg-white px-4 py-3 text-[13px] text-[#454839]">
                    <span className="h-2 w-2 rounded-full bg-[#11120f] animate-ping" />
                    <span>AI Mentor is thinking...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-[#e5e7df] bg-white p-3 sm:p-4 flex flex-col gap-2.5">
            {sendError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle size={14} className="shrink-0" />
                  <span className="break-words">{sendError}</span>
                </div>
                {draft.trim() && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSend()}
                    disabled={sending}
                  >
                    Retry
                  </Button>
                )}
              </div>
            )}

            {atMessageLimit && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 flex items-center justify-between gap-2">
                <span>
                  This conversation has reached the {MAX_CONVERSATION_MESSAGES}
                  -message limit.
                </span>
                <Button size="sm" onClick={handleStartNewChat}>
                  Start New Chat
                </Button>
              </div>
            )}

            <div className="flex items-end gap-2.5">
              <textarea
                id="mentor-composer"
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={sending || atMessageLimit}
                maxLength={MAX_MENTOR_MESSAGE_LENGTH + 50}
                placeholder={
                  atMessageLimit
                    ? 'Conversation message limit reached.'
                    : 'Ask your AI Mentor a startup question... (Enter to send, Shift+Enter for new line)'
                }
                className="flex-1 resize-none rounded-xl border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none disabled:opacity-60"
              />
              <Button
                onClick={() => handleSend()}
                disabled={
                  sending ||
                  atMessageLimit ||
                  !draft.trim() ||
                  draft.trim().length > MAX_MENTOR_MESSAGE_LENGTH
                }
                aria-label="Send message"
                className="shrink-0"
              >
                <Send size={15} />
                <span className="hidden sm:inline">
                  {sending ? 'Sending...' : 'Send'}
                </span>
              </Button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#77796f]">
              <span>
                AI Mentor guidance is informational and not legal or financial advice.
              </span>
              <span
                className={`font-mono ${
                  draft.trim().length > MAX_MENTOR_MESSAGE_LENGTH
                    ? 'text-red-700 font-semibold'
                    : ''
                }`}
              >
                {draft.trim().length} / {MAX_MENTOR_MESSAGE_LENGTH}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Mobile Conversation History Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-label="Conversation History"
        >
          <div className="w-80 max-w-[85vw] bg-white h-full p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#e5e7df] pb-3">
              <h2 className="text-[16px] font-semibold text-[#11120f]">
                Conversation History
              </h2>
              <button
                type="button"
                aria-label="Close conversation history"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{sidebarContent}</div>
          </div>
          <div
            className="flex-1"
            onClick={() => setMobileDrawerOpen(false)}
          />
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-conversation-title"
        >
          <div className="w-full max-w-[440px] rounded-2xl border border-[#e5e7df] bg-white p-6 text-[#11120f] animate-fade-up">
            <div className="flex items-start justify-between gap-3">
              <h3
                id="delete-conversation-title"
                className="text-[18px] font-semibold"
              >
                Delete Conversation?
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                disabled={deleting}
                aria-label="Close delete dialog"
                className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-3 text-[14px] leading-[22px] text-[#454839]">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-[#11120f]">
                {deleteTarget.title}
              </span>
              ? All messages in this conversation will be permanently removed.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="dark"
                size="sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="bg-red-700 text-white hover:bg-red-800"
              >
                {deleting ? 'Deleting...' : 'Delete Conversation'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
