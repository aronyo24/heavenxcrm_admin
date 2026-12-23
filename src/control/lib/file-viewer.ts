/** Open documents in a viewer on top of the page instead of a new browser tab.
 *
 * Call viewFiles() from any click handler; <FileViewerHost /> (mounted once in
 * App) shows them. Files are fetched with the signed-in session by `load`,
 * because nothing in the CRM is a public link. */

export interface ViewerFile {
  name: string
  /** MIME type, when known; otherwise guessed from the file name. */
  contentType?: string
  size?: number | null
  /** Second line in the list, e.g. "Passport · uploaded 3 May". */
  caption?: string
  load: () => Promise<Blob>
  /** Offered when the file can't be fetched here (e.g. stored on another site). */
  openUrl?: string
}

export interface ViewerState {
  files: ViewerFile[]
  index: number
  /** Shown above the list of files, e.g. "Asha Begum's documents". */
  title?: string
}

let state: ViewerState | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

export function viewFiles(files: ViewerFile[], index = 0, title?: string) {
  if (!files.length) return
  state = { files, index: Math.min(Math.max(index, 0), files.length - 1), title }
  emit()
}

export function viewFile(file: ViewerFile) {
  viewFiles([file], 0)
}

export function closeViewer() {
  state = null
  emit()
}

export function subscribeViewer(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const viewerSnapshot = () => state

export type PreviewKind = "pdf" | "image" | "text" | "none"

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i
const TEXT = /\.(txt|csv|log|md|json)$/i

export function previewKind(file: Pick<ViewerFile, "name" | "contentType">, blobType = ""): PreviewKind {
  const type = (file.contentType || blobType || "").toLowerCase()
  if (type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf"
  // SVG can carry scripts, so it's shown only as an <img>, never in a frame.
  if (type.startsWith("image/") || IMAGE.test(file.name)) return "image"
  if (type.startsWith("text/") || type === "application/json" || TEXT.test(file.name)) return "text"
  return "none"
}

export function extensionOf(name: string) {
  const match = /\.([a-z0-9]{1,6})$/i.exec(name)
  return match ? match[1].toUpperCase() : "FILE"
}

export function readableSize(bytes?: number | null) {
  if (!bytes) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** A file behind a plain link (older uploads): fetched with the session cookie. */
export function linkedFile(url: string, caption?: string): ViewerFile {
  const href = /^(https?:)?\/\//i.test(url) || url.startsWith("/") ? url : `/${url}`
  const last = href.split("?")[0].split("/").pop() || "file"
  let name = last
  try { name = decodeURIComponent(last) } catch { /* keep it as written */ }
  return {
    name, caption, openUrl: href,
    load: async () => {
      const response = await fetch(href, { credentials: "include" })
      if (!response.ok) throw new Error(`${name} could not be loaded (${response.status}).`)
      return response.blob()
    },
  }
}
