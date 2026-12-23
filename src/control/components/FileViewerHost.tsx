import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  AlertTriangle, ChevronLeft, ChevronRight, Download, FileImage, FileSpreadsheet, FileText, File as FileIcon,
  Loader2, Minus, Plus, Printer, RotateCw, X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { saveBlob } from "../lib/support-files"
import {
  closeViewer, extensionOf, previewKind, readableSize, subscribeViewer, viewerSnapshot,
  type PreviewKind, type ViewerFile, type ViewerState,
} from "../lib/file-viewer"
import { cn } from "@/lib/utils"

type Loaded =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; blob: Blob; url: string; kind: PreviewKind; text?: string }

const PDF = "application/pdf"
const TEXT_LIMIT = 300_000

function TypeIcon({ file, className }: { file: ViewerFile; className?: string }) {
  const kind = previewKind(file)
  const Icon = kind === "image" ? FileImage : kind === "pdf" ? FileText : /\.(csv|xlsx?)$/i.test(file.name) ? FileSpreadsheet : FileIcon
  const tone = kind === "image" ? "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
    : kind === "pdf" ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
      : "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
  return <span className={cn("flex flex-shrink-0 items-center justify-center rounded-lg", tone, className)}><Icon className="h-4 w-4" /></span>
}

/** The document viewer: mounted once, opened with viewFiles(). */
export function FileViewerHost() {
  const viewer = useSyncExternalStore(subscribeViewer, viewerSnapshot)
  return (
    <DialogPrimitive.Root open={viewer !== null} onOpenChange={(open) => { if (!open) closeViewer() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-2 z-[60] flex flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:inset-4 lg:inset-x-[4vw] lg:inset-y-5"
        >
          {viewer ? <Viewer key={viewer.files.map((f) => f.name).join("|")} viewer={viewer} /> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Viewer({ viewer }: { viewer: ViewerState }) {
  const { files } = viewer
  const [index, setIndex] = useState(viewer.index)
  const [loaded, setLoaded] = useState<Map<number, Loaded>>(() => new Map())
  const [zoom, setZoom] = useState<number | "fit">("fit")
  const [rotate, setRotate] = useState(0)
  const frame = useRef<HTMLIFrameElement>(null)
  const urls = useRef<string[]>([])
  const file = files[index]
  const current = loaded.get(index) ?? { status: "loading" as const }

  const load = useCallback((at: number) => {
    setLoaded((map) => new Map(map).set(at, { status: "loading" }))
    files[at].load()
      .then(async (raw) => {
        const kind = previewKind(files[at], raw.type)
        // A PDF only shows in the frame when the blob says it is one.
        const blob = kind === "pdf" && raw.type !== PDF ? new Blob([raw], { type: PDF }) : raw
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        const text = kind === "text" ? (await blob.slice(0, TEXT_LIMIT).text()) : undefined
        setLoaded((map) => new Map(map).set(at, { status: "ready", blob, url, kind, text }))
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : "This file could not be opened."
        setLoaded((map) => new Map(map).set(at, { status: "error", message }))
      })
  }, [files])

  // Each file is fetched once, when it is first shown.
  const asked = useRef(new Set<number>())
  useEffect(() => {
    if (asked.current.has(index)) return
    asked.current.add(index)
    load(index)
  }, [index, load])

  useEffect(() => () => { urls.current.forEach((url) => URL.revokeObjectURL(url)) }, [])

  const go = useCallback((step: number) => {
    setIndex((i) => Math.min(Math.max(i + step, 0), files.length - 1))
    setZoom("fit")
    setRotate(0)
  }, [files.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === "ArrowRight") go(1)
      else if (e.key === "ArrowLeft") go(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [go])

  const ready = current.status === "ready" ? current : null
  const many = files.length > 1
  const facts = [extensionOf(file.name), readableSize(file.size ?? ready?.blob.size), file.caption].filter(Boolean).join(" · ")

  return (
    <>
      {/* Top bar */}
      <div className="flex flex-shrink-0 items-center gap-3 border-b bg-card px-3 py-2.5 sm:px-4">
        <TypeIcon file={file} className="h-9 w-9" />
        <div className="min-w-0 flex-1 leading-tight">
          <DialogPrimitive.Title className="truncate text-sm font-semibold" title={file.name}>{file.name}</DialogPrimitive.Title>
          <p className="truncate text-xs text-muted-foreground">{facts}</p>
        </div>

        {ready?.kind === "image" ? (
          <div className="hidden items-center gap-0.5 rounded-lg border bg-muted/40 p-0.5 md:flex">
            <IconButton label="Zoom out" onClick={() => setZoom((z) => Math.max(25, (z === "fit" ? 100 : z) - 25))}><Minus /></IconButton>
            <button type="button" onClick={() => setZoom("fit")} className="min-w-[3.25rem] rounded-md px-1.5 text-xs font-medium tabular-nums hover:bg-background" title="Fit to screen">
              {zoom === "fit" ? "Fit" : `${zoom}%`}
            </button>
            <IconButton label="Zoom in" onClick={() => setZoom((z) => Math.min(400, (z === "fit" ? 100 : z) + 25))}><Plus /></IconButton>
            <IconButton label="Rotate" onClick={() => setRotate((r) => (r + 90) % 360)}><RotateCw /></IconButton>
          </div>
        ) : null}

        {many ? (
          <div className="flex items-center gap-1">
            <IconButton label="Previous file" disabled={index === 0} onClick={() => go(-1)}><ChevronLeft /></IconButton>
            <span className="min-w-[3rem] text-center text-xs font-medium tabular-nums text-muted-foreground">{index + 1} / {files.length}</span>
            <IconButton label="Next file" disabled={index === files.length - 1} onClick={() => go(1)}><ChevronRight /></IconButton>
          </div>
        ) : null}

        {ready?.kind === "pdf" ? (
          <Button type="button" variant="outline" size="sm" className="hidden gap-1.5 sm:inline-flex" onClick={() => frame.current?.contentWindow?.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
        ) : null}
        <Button type="button" size="sm" className="gap-1.5" disabled={!ready} onClick={() => ready && saveBlob(ready.blob, file.name)}>
          <Download className="h-4 w-4" /> <span className="hidden sm:inline">Download</span>
        </Button>
        <DialogPrimitive.Close asChild>
          <button type="button" aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </DialogPrimitive.Close>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Every document, to move through them without closing */}
        {many ? (
          <aside className="hidden w-72 flex-shrink-0 flex-col border-r bg-muted/20 md:flex">
            <p className="border-b px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {viewer.title ?? "Documents"} <span className="font-normal normal-case tracking-normal">({files.length})</span>
            </p>
            <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <button
                    type="button" onClick={() => go(i - index)} aria-current={i === index ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                      i === index ? "bg-background shadow-sm ring-1 ring-border" : "hover:bg-background/70",
                    )}
                  >
                    <TypeIcon file={f} className="h-8 w-8" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className={cn("block truncate text-sm", i === index && "font-semibold")}>{f.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{f.caption || extensionOf(f.name)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </aside>
        ) : null}

        <div className="relative min-w-0 flex-1 bg-slate-100 dark:bg-slate-950">
          {current.status === "loading" ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-600" /> Opening {file.name}…
            </div>
          ) : current.status === "error" ? (
            <Message icon={AlertTriangle} title="This file could not be opened" text={current.message}
              action={
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => load(index)}>Try again</Button>
                  {file.openUrl ? <Button asChild variant="ghost"><a href={file.openUrl} target="_blank" rel="noreferrer">Open in a new tab</a></Button> : null}
                </div>
              } />
          ) : current.kind === "pdf" ? (
            <iframe ref={frame} title={file.name} src={`${current.url}#view=FitH`} className="h-full w-full border-0 bg-white" />
          ) : current.kind === "image" ? (
            <div className={cn("h-full w-full overflow-auto p-4", zoom === "fit" && "flex items-center justify-center")}>
              <img
                src={current.url} alt={file.name} draggable={false}
                style={{ transform: rotate ? `rotate(${rotate}deg)` : undefined, width: zoom === "fit" ? undefined : `${zoom}%` }}
                className={cn("mx-auto rounded-md bg-white shadow-lg transition-transform", zoom === "fit" && "max-h-full max-w-full object-contain")}
              />
            </div>
          ) : current.kind === "text" ? (
            <pre className="h-full w-full overflow-auto whitespace-pre-wrap break-words bg-white p-6 font-mono text-[13px] leading-relaxed text-slate-800 dark:bg-slate-900 dark:text-slate-200">
              {current.text}
            </pre>
          ) : (
            <Message icon={FileIcon} title={`${extensionOf(file.name)} files can't be shown here`}
              text="Download it to open it in the program it was made with."
              action={<Button className="gap-1.5" onClick={() => saveBlob(current.blob, file.name)}><Download className="h-4 w-4" /> Download {file.name}</Button>} />
          )}
        </div>
      </div>
    </>
  )
}

function IconButton({ label, children, ...props }: { label: string; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} {...props}
      className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4">
      {children}
    </button>
  )
}

function Message({ icon: Icon, title, text, action }: { icon: React.ElementType; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-muted-foreground shadow-sm ring-1 ring-border"><Icon className="h-6 w-6" /></span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  )
}
