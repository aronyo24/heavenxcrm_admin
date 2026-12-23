import { useState } from "react"
import { toast } from "sonner"

// Same limits as the server (apps.control.support.clean_files).
export const MAX_FILES = 5
export const MAX_FILE_MB = 8
export const FILE_TYPES = ".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.csv,.xlsx,.docx"

export function checkFiles(current: File[], added: File[]): { files: File[]; error?: string } {
  const allowed = FILE_TYPES.split(",")
  const files = [...current]
  for (const file of added) {
    const ext = file.name.includes(".") ? `.${file.name.split(".").pop()!.toLowerCase()}` : ""
    if (!allowed.includes(ext)) return { files, error: `${file.name}: this file type cannot be attached.` }
    if (file.size > MAX_FILE_MB * 1024 * 1024) return { files, error: `${file.name} is larger than ${MAX_FILE_MB} MB.` }
    if (files.length >= MAX_FILES) return { files, error: `You can attach up to ${MAX_FILES} files.` }
    files.push(file)
  }
  return { files }
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Files from a paste or a drop, renamed so pasted screenshots are not all "image.png". */
export function filesFrom(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).map((file) => {
    if (file.name && file.name !== "image.png") return file
    const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg")
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
    return new File([file], `screenshot-${stamp}.${ext}`, { type: file.type })
  })
}

export function useFileList() {
  const [files, setFiles] = useState<File[]>([])
  const add = (added: File[]) => {
    if (added.length === 0) return
    const result = checkFiles(files, added)
    setFiles(result.files)
    if (result.error) toast.error(result.error)
  }
  return {
    files,
    add,
    remove: (index: number) => setFiles((f) => f.filter((_, i) => i !== index)),
    clear: () => setFiles([]),
  }
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** "21 Dec 2026, 9:14 PM"; `short` drops the year while it is this year. */
export function noteTime(iso: string, short = false): string {
  const date = new Date(iso)
  return date.toLocaleString([], {
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
    ...(short && date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  })
}
