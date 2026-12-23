import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Building2, ExternalLink, Lock, Mail, MessageSquareReply, Monitor, StickyNote, UserCheck } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Empty, NativeSelect, Panel, Spinner } from "../components/widgets"
import { PriorityLabel, ReplyBox, StatusBadge, TicketThread } from "../components/support-parts"
import { fetchSupportTicket, noteSupportTicket, replySupportTicket, updateSupportTicket } from "../lib/api"
import { useControlAuth } from "../lib/auth"
import { formatDateTime, timeAgo } from "../lib/format"
import type { SupportTicketDetail, TicketPriority, TicketStatus } from "../lib/types"

const STATUSES: { value: TicketStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "waiting", label: "Waiting for customer" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
]

const AFTER_REPLY: { value: TicketStatus; label: string }[] = [
  { value: "waiting", label: "Waiting for customer" },
  { value: "in_progress", label: "Still in progress" },
  { value: "resolved", label: "Resolved" },
]

const changed = () => window.dispatchEvent(new Event("control:support-changed"))

function duration(from: string, to: string) {
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 6) / 10
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`
}

export default function SupportTicketPage() {
  const { id } = useParams()
  const { can, developer } = useControlAuth()
  const [ticket, setTicket] = useState<SupportTicketDetail | null>(null)
  const [missing, setMissing] = useState(false)
  const [mode, setMode] = useState<"reply" | "note">("reply")
  const [after, setAfter] = useState<TicketStatus>("waiting")
  const [saving, setSaving] = useState(false)

  const load = useCallback((quiet = false) => fetchSupportTicket(id!)
    .then((next) => {
      setTicket(next)
      setMissing(false)
      if (!quiet) changed()
    })
    .catch((e: Error) => {
      if (quiet) return
      setMissing(true)
      toast.error(e.message)
    }), [id])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(true) }, 30000)
    return () => clearInterval(timer)
  }, [load])

  if (!can("support.manage")) return <Empty>You need the “support.manage” permission to answer support tickets.</Empty>
  if (missing) return <Empty>This ticket does not exist. <Link to="/support" className="underline">Back to tickets</Link></Empty>
  // Also while moving from one ticket to another ("Other tickets").
  if (!ticket || String(ticket.id) !== id) return <div className="flex justify-center p-10"><Spinner className="h-5 w-5" /></div>

  const update = async (body: { status?: TicketStatus; priority?: TicketPriority; assigned_to?: number | null }, done: string) => {
    setSaving(true)
    try {
      setTicket(await updateSupportTicket(ticket.id, body))
      toast.success(done)
      changed()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const send = async (message: string, files: File[]) => {
    if (!message) {
      toast.error(mode === "reply" ? "Write a reply." : "Write the note.")
      return false
    }
    try {
      if (mode === "reply") {
        setTicket(await replySupportTicket(ticket.id, message, files, after))
        toast.success(`Reply sent to ${ticket.requester_name}`, { description: "They also get it by email." })
      } else {
        setTicket(await noteSupportTicket(ticket.id, message, files))
        toast.success("Note added. Only the HeavenxCRM team can see it.")
      }
      changed()
      return true
    } catch (e) {
      toast.error((e as Error).message)
      return false
    }
  }

  const mine = ticket.assigned_to === developer?.id
  const agentIds = new Set(ticket.agents.map((a) => a.id))

  return (
    <div className="space-y-5">
      <Link to="/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All tickets
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium tabular-nums tracking-wide text-muted-foreground">{ticket.number} · {ticket.tenant_name} · {ticket.category_label}</p>
          <h1 className="mt-1 break-words text-2xl font-bold tracking-tight">{ticket.subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <StatusBadge status={ticket.status} />
            <PriorityLabel priority={ticket.priority} label={`${ticket.priority_label} priority`} />
            {ticket.awaiting === "support" && ["open", "in_progress", "waiting"].includes(ticket.status) && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Customer waiting {timeAgo(ticket.last_reply_at ?? ticket.created_at).replace(" ago", "")}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!mine && agentIds.has(developer?.id ?? -1) && (
            <Button variant="outline" size="sm" disabled={saving} onClick={() => update({ assigned_to: developer!.id }, "Assigned to you")}>
              <UserCheck className="h-4 w-4" /> Assign to me
            </Button>
          )}
          {ticket.status !== "resolved" && ticket.status !== "closed" && (
            <Button size="sm" disabled={saving} onClick={() => update({ status: "resolved" }, "Marked as resolved")}>Mark resolved</Button>
          )}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <div className="rounded-xl border bg-muted/20 p-4 sm:p-5">
            <TicketThread entries={ticket.entries} viewer="support" />
          </div>

          {ticket.status === "closed" && mode === "reply" && (
            <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
              <Lock className="mt-0.5 h-4 w-4 flex-shrink-0" />
              The customer closed this ticket. A reply still reaches them by email; set the status below if it needs work again.
            </div>
          )}

          <div className="space-y-2">
            <div className="inline-flex rounded-lg bg-muted p-1 text-sm" role="tablist">
              <button type="button" role="tab" aria-selected={mode === "reply"} onClick={() => setMode("reply")}
                className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                  mode === "reply" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                <MessageSquareReply className="h-4 w-4" /> Reply to customer
              </button>
              <button type="button" role="tab" aria-selected={mode === "note"} onClick={() => setMode("note")}
                className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                  mode === "note" ? "bg-background text-amber-700 shadow-sm dark:text-amber-400" : "text-muted-foreground hover:text-foreground")}>
                <StickyNote className="h-4 w-4" /> Internal note
              </button>
            </div>
            <div className={cn(mode === "note" && "[&>div]:border-amber-400/60 [&>div]:bg-amber-50/60 dark:[&>div]:bg-amber-500/5")}>
              <ReplyBox
                key={mode}
                onSend={send}
                placeholder={mode === "reply"
                  ? `Write to ${ticket.requester_name}. They see it in the CRM and by email.`
                  : "Only the HeavenxCRM team sees notes: findings, links, what you tried…"}
                sendLabel={mode === "reply" ? "Send reply" : "Add note"}
                extra={mode === "reply" ? (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    Then
                    <NativeSelect className="h-8 w-48 text-xs" value={after} onChange={(e) => setAfter(e.target.value as TicketStatus)}>
                      {AFTER_REPLY.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </NativeSelect>
                  </label>
                ) : undefined}
              />
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <Panel title="Manage">
            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Status</span>
                <NativeSelect value={ticket.status} disabled={saving}
                  onChange={(e) => update({ status: e.target.value as TicketStatus }, "Status changed")}>
                  {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </NativeSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Priority</span>
                <NativeSelect value={ticket.priority} disabled={saving}
                  onChange={(e) => update({ priority: e.target.value as TicketPriority }, "Priority changed")}>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </NativeSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Assigned to</span>
                <NativeSelect value={ticket.assigned_to ?? ""} disabled={saving}
                  onChange={(e) => update({ assigned_to: e.target.value ? Number(e.target.value) : null }, "Assignment changed")}>
                  <option value="">Nobody</option>
                  {ticket.assigned_to && !agentIds.has(ticket.assigned_to) && <option value={ticket.assigned_to}>{ticket.assigned_name}</option>}
                  {ticket.agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.id === developer?.id ? " (you)" : ""}</option>)}
                </NativeSelect>
              </label>
            </div>
          </Panel>

          <Panel title="Customer">
            <dl className="space-y-2.5 text-sm">
              <Row label="Name">{ticket.requester_name}<span className="block text-xs text-muted-foreground">{ticket.requester_role_label}</span></Row>
              <Row label="Email">
                <a href={`mailto:${ticket.requester_email}`} className="inline-flex items-center gap-1 break-all text-cyan-700 hover:underline dark:text-cyan-400">
                  <Mail className="h-3 w-3 flex-shrink-0" />{ticket.requester_email}
                </a>
              </Row>
              <Row label="Company">
                <Link to={`/companies/${ticket.tenant_slug}`} className="inline-flex items-center gap-1 text-cyan-700 hover:underline dark:text-cyan-400">
                  <Building2 className="h-3 w-3" />{ticket.tenant_name}
                </Link>
              </Row>
              {/^https?:\/\//i.test(ticket.page_url) && (
                <Row label="Was on">
                  <a href={ticket.page_url} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1 break-all text-xs text-cyan-700 hover:underline dark:text-cyan-400">
                    {pagePath(ticket.page_url)}<ExternalLink className="mt-0.5 h-3 w-3 flex-shrink-0" />
                  </a>
                </Row>
              )}
              {ticket.user_agent && (
                <Row label="Browser"><span className="inline-flex items-start gap-1 text-xs text-muted-foreground"><Monitor className="mt-0.5 h-3 w-3 flex-shrink-0" />{browser(ticket.user_agent)}</span></Row>
              )}
            </dl>
          </Panel>

          <Panel title="Timing">
            <dl className="space-y-2.5 text-sm">
              <Row label="Opened">{formatDateTime(ticket.created_at)}</Row>
              <Row label="First answer">
                {ticket.first_response_at
                  ? <>{formatDateTime(ticket.first_response_at)}<span className="block text-xs text-muted-foreground">after {duration(ticket.created_at, ticket.first_response_at)}</span></>
                  : <span className="text-amber-700 dark:text-amber-400">Not answered yet</span>}
              </Row>
              {ticket.requester_seen_at && <Row label="Customer read">{formatDateTime(ticket.requester_seen_at)}</Row>}
              {ticket.resolved_at && <Row label="Resolved">{formatDateTime(ticket.resolved_at)}</Row>}
              {ticket.closed_at && <Row label="Closed">{formatDateTime(ticket.closed_at)}</Row>}
            </dl>
          </Panel>

          {ticket.other_tickets.length > 0 && (
            <Panel title={`Other tickets from ${ticket.requester_name.split(" ")[0]}`}>
              <ul className="space-y-2 text-sm">
                {ticket.other_tickets.map((o) => (
                  <li key={o.id}>
                    <Link to={`/support/${o.id}`} className="block rounded-md p-2 hover:bg-muted">
                      <span className="block truncate font-medium">{o.subject}</span>
                      <span className="text-xs text-muted-foreground">{o.number} · {o.status_label} · {timeAgo(o.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </aside>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

function pagePath(url: string) {
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname}`
  } catch {
    return url
  }
}

/** "Chrome on Windows" from a user-agent string; good enough to reproduce a problem. */
function browser(ua: string) {
  const name = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser"
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : ""
  return os ? `${name} on ${os}` : name
}
