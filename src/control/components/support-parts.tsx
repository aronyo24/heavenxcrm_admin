import { useEffect, useRef, useState } from "react"
import {
  CheckCircle2, CircleDot, Clock3, Eye, FileText, Hourglass, Loader2, Lock, Paperclip, RotateCcw, Send,
  ShieldCheck, Sparkles, UserCheck, Wrench, X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { viewFiles } from "../lib/file-viewer"
import { cn } from "@/lib/utils"
import { fetchSupportAttachment } from "../lib/api"
import { FILE_TYPES, fileSize, filesFrom, MAX_FILE_MB, MAX_FILES, noteTime, useFileList } from "../lib/support-files"
import type { TicketAttachment, TicketEntry, TicketPriority, TicketStatus } from "../lib/types"

// -- status and priority -------------------------------------------------------------

const STATUS_STYLE: Record<TicketStatus, { cls: string; icon: React.ElementType; label: string }> = {
  open: { cls: "bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300", icon: CircleDot, label: "Open" },
  in_progress: { cls: "bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300", icon: Wrench, label: "In progress" },
  waiting: { cls: "bg-amber-500/10 text-amber-700 ring-amber-500/30 dark:text-amber-300", icon: Hourglass, label: "Waiting for customer" },
  resolved: { cls: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300", icon: CheckCircle2, label: "Resolved" },
  closed: { cls: "bg-slate-500/10 text-slate-600 ring-slate-500/25 dark:text-slate-300", icon: Lock, label: "Closed" },
}

export function StatusBadge({ status, className }: { status: TicketStatus; className?: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", s.cls, className)}>
      <s.icon className="h-3 w-3" /> {s.label}
    </span>
  )
}

const PRIORITY_STYLE: Record<TicketPriority, string> = {
  low: "text-slate-500",
  normal: "text-sky-600 dark:text-sky-400",
  high: "text-amber-600 dark:text-amber-400",
  urgent: "text-red-600 dark:text-red-400",
}

export function PriorityLabel({ priority, label }: { priority: TicketPriority; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", PRIORITY_STYLE[priority])}>
      <span className={cn("h-1.5 w-1.5 rounded-full bg-current", priority === "urgent" && "animate-pulse")} /> {label}
    </span>
  )
}

// -- attachments ---------------------------------------------------------------------

function ImageThumb({ attachment, load, onOpen }: { attachment: TicketAttachment; load: (id: number) => Promise<Blob>; onOpen: () => void }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let made: string | undefined
    let live = true
    load(attachment.id).then((blob) => {
      if (!live) return
      made = URL.createObjectURL(blob)
      setUrl(made)
    }).catch(() => {})
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [attachment.id, load])
  return (
    <button type="button" onClick={onOpen} title={`View ${attachment.name}`} aria-label={`View ${attachment.name}`}
      className="block h-24 w-32 overflow-hidden rounded-lg border bg-muted/50 transition hover:ring-2 hover:ring-cyan-500/40">
      {url ? <img src={url} alt={attachment.name} className="h-full w-full object-cover" />
        : <span className="flex h-full items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></span>}
    </button>
  )
}

/** Screenshots and files of one message; each opens in the viewer with the others. */
export function Attachments({ items, load = fetchSupportAttachment, tone = "light" }: {
  items: TicketAttachment[]
  load?: (id: number) => Promise<Blob>
  tone?: "light" | "dark"
}) {
  if (items.length === 0) return null
  const images = items.filter((a) => a.is_image)
  const files = items.filter((a) => !a.is_image)
  const ordered = [...images, ...files]
  const view = (a: TicketAttachment) => viewFiles(
    ordered.map((x) => ({ name: x.name, contentType: x.content_type, size: x.size, load: () => load(x.id) })),
    ordered.indexOf(a), "Attachments",
  )
  return (
    <div className="mt-3 space-y-2">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">{images.map((a) => <ImageThumb key={a.id} attachment={a} load={load} onOpen={() => view(a)} />)}</div>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((a) => (
            <button key={a.id} type="button" onClick={() => view(a)}
              className={cn("inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                tone === "dark" ? "border-white/20 bg-white/10 hover:bg-white/15" : "bg-background hover:bg-muted")}>
              <FileText className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="truncate font-medium">{a.name}</span>
              <span className="flex-shrink-0 opacity-60">{fileSize(a.size)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// -- picking files -------------------------------------------------------------------

export function FileChips({ files, onRemove }: { files: File[]; onRemove: (index: number) => void }) {
  if (files.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {files.map((file, i) => (
        <span key={`${file.name}-${i}`} className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-md border bg-muted/50 py-1 pl-2 pr-1 text-xs">
          <Paperclip className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
          <span className="truncate">{file.name}</span>
          <span className="flex-shrink-0 text-muted-foreground">{fileSize(file.size)}</span>
          <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${file.name}`}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  )
}

export function AttachButton({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" multiple accept={FILE_TYPES} className="hidden"
        onChange={(e) => { onFiles(filesFrom(e.target.files)); e.target.value = "" }} />
      <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" disabled={disabled}
        onClick={() => input.current?.click()} title={`Up to ${MAX_FILES} files, ${MAX_FILE_MB} MB each`}>
        <Paperclip className="h-4 w-4" /> Attach
      </Button>
    </>
  )
}

/** The reply box under a conversation. Paste or drop screenshots straight in. */
export function ReplyBox({ onSend, placeholder, sendLabel = "Send reply", extra }: {
  onSend: (message: string, files: File[]) => Promise<boolean>
  placeholder: string
  sendLabel?: string
  extra?: React.ReactNode
}) {
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [dragging, setDragging] = useState(false)
  const list = useFileList()

  const send = async () => {
    if (!message.trim() && list.files.length === 0) return
    setSending(true)
    const ok = await onSend(message.trim(), list.files)
    setSending(false)
    if (ok) {
      setMessage("")
      list.clear()
    }
  }

  return (
    <div
      className={cn("rounded-xl border bg-card shadow-sm transition-colors", dragging && "border-emerald-500 ring-2 ring-emerald-500/30")}
      onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); list.add(filesFrom(e.dataTransfer.files)) }}
    >
      <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onPaste={(e) => {
          const pasted = filesFrom(e.clipboardData.files)
          if (pasted.length) { e.preventDefault(); list.add(pasted) }
        }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send() } }}
        placeholder={placeholder}
        rows={4}
        maxLength={10000}
        className="resize-y rounded-b-none border-0 bg-transparent shadow-none focus-visible:ring-0"
      />
      {list.files.length > 0 && <div className="px-3 pb-2"><FileChips files={list.files} onRemove={list.remove} /></div>}
      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-2 py-2">
        <AttachButton onFiles={list.add} disabled={sending} />
        <span className="hidden text-xs text-muted-foreground sm:inline">Paste or drop screenshots here · Ctrl+Enter to send</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {extra}
          <Button type="button" size="sm" className="gap-1.5" disabled={sending || (!message.trim() && list.files.length === 0)} onClick={() => void send()}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {sendLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

// -- the conversation ----------------------------------------------------------------

function initials(name: string) {
  return name.split(/[\s·]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"
}

function eventText(entry: TicketEntry, viewer: "company" | "support"): { icon: React.ElementType; text: React.ReactNode; tone: string } {
  const who = <span className="font-medium text-foreground">{entry.author_name}</span>
  const to = entry.data?.to === "waiting" ? "Waiting for customer" : entry.data?.to_label
  switch (entry.event) {
    case "created":
      return { icon: Sparkles, tone: "text-sky-600", text: <>{who} opened this ticket</> }
    case "seen":
      return {
        icon: Eye, tone: "text-emerald-600",
        text: viewer === "company" ? <>Seen by {who}</> : <>{who} opened the ticket</>,
      }
    case "assigned":
      return { icon: UserCheck, tone: "text-violet-600", text: <>{who} assigned it to <span className="font-medium text-foreground">{to}</span></> }
    case "priority":
      return { icon: Clock3, tone: "text-amber-600", text: <>{who} changed the priority from {entry.data?.from_label} to <span className="font-medium text-foreground">{to}</span></> }
    case "reopened":
      return { icon: RotateCcw, tone: "text-sky-600", text: <>{who} reopened the ticket</> }
    default:
      return { icon: CircleDot, tone: "text-muted-foreground", text: <>{who} changed the status to <span className="font-medium text-foreground">{to}</span></> }
  }
}

/** Messages as cards, and what happened in between as quiet lines. `viewer`
 * says whose screen this is: their own messages sit on the right. */
export function TicketThread({ entries, viewer, load }: {
  entries: TicketEntry[]
  viewer: "company" | "support"
  load?: (id: number) => Promise<Blob>
}) {
  const mineType = viewer === "company" ? "requester" : "support"
  return (
    <ol className="space-y-4">
      {entries.map((entry) => {
        if (entry.kind === "event") {
          const e = eventText(entry, viewer)
          return (
            <li key={entry.id} className="flex items-center gap-2 pl-2 text-xs text-muted-foreground">
              <span className={cn("flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border bg-background", e.tone)}>
                <e.icon className="h-3 w-3" />
              </span>
              <span className="min-w-0">{e.text}</span>
              <span className="flex-shrink-0 whitespace-nowrap">· {noteTime(entry.created_at, true)}</span>
            </li>
          )
        }
        const note = entry.kind === "note"
        const mine = entry.author_type === mineType
        const fromSupport = entry.author_type === "support"
        return (
          <li key={entry.id} className={cn("flex gap-3", mine && "flex-row-reverse")}>
            <span className={cn(
              "mt-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              fromSupport ? "bg-gradient-to-br from-cyan-600 to-[#13204a] text-white" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
            )}>
              {fromSupport ? <ShieldCheck className="h-4 w-4" /> : initials(entry.author_name)}
            </span>
            <div className={cn("min-w-0 max-w-[85%] flex-1 sm:flex-none sm:basis-[75%]", mine && "flex flex-col items-end")}>
              <div className={cn("mb-1 flex flex-wrap items-baseline gap-x-2 text-xs", mine && "justify-end")}>
                <span className="font-semibold text-foreground">{entry.author_name}</span>
                {note && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Internal note</span>}
                <span className="text-muted-foreground">{noteTime(entry.created_at)}</span>
              </div>
              <div className={cn(
                "w-full rounded-2xl border px-4 py-3 text-sm shadow-sm",
                note ? "border-amber-300/60 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
                  : mine ? "rounded-tr-sm border-emerald-600/20 bg-emerald-50 dark:bg-emerald-500/10"
                    : "rounded-tl-sm bg-card",
              )}>
                {entry.body && <p className="whitespace-pre-wrap break-words leading-relaxed">{entry.body}</p>}
                <Attachments items={entry.attachments} load={load} />
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
