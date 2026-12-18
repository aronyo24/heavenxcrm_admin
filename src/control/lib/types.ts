export type TenantStatus = "active" | "suspended" | "inactive"
export type ProvisioningStatus = "pending" | "provisioning" | "ready" | "failed"
export type AlertLevel = "warning" | "critical" | null

export interface Developer {
  id: number
  email: string
  full_name: string
  role: string
  role_label: string
  permissions: string[]
  mfa_enabled: boolean
  mfa_enabled_at: string | null
  mfa_required: boolean
  recovery_codes_left: number
  last_login_at: string | null
}

export interface MfaSetup {
  secret: string
  otpauth_uri: string
  issuer: string
  account: string
}

export interface PlatformSecurity {
  require_developer_mfa: boolean
  enforced_by_server: boolean
  updated_at: string | null
  updated_by: string | null
  members_without_mfa: string[]
  recovery_code_count: number
}

export interface Plan {
  id: number
  code: string
  name: string
  description: string
  monthly_price: string
  currency: string
  max_users: number | null
  storage_limit_mb: number
  features: string[]
  is_active: boolean
  sort_order: number
  /** Website pricing section (heavenxcrm/ marketing site). */
  is_public: boolean
  is_featured: boolean
  tagline: string
  /** Full price for one year; null = 12 x monthly. */
  yearly_price: string | null
  custom_pricing: boolean
  cta_label: string
  /** Website discount, 0-100 (0 = none), optional label and last day. */
  discount_percent: number
  discount_label: string
  discount_ends: string | null
  /** Read-only: discount is set and has not ended. */
  discount_active?: boolean
  tenant_count?: number
}

/** One row of the website's "Compare every plan" table; values keyed by plan id. */
export type ComparisonValue = boolean | string
export interface ComparisonRow {
  id?: number
  group: string
  label: string
  values: Record<string, ComparisonValue>
}

export interface Usage {
  database_bytes: number
  documents_bytes: number
  images_bytes: number
  other_files_bytes: number
  file_bytes: number
  file_count: number
  total_bytes: number
  storage_limit_mb: number | null
  usage_percent: number | null
  alert: AlertLevel
  user_count: number
  staff_count: number
  lead_count: number
  application_count: number
  error: string
  collected_at: string
}

export interface TenantDatabase {
  engine: string
  name: string
  display_name: string
  host: string
  port: string
  user: string
  has_password: boolean
  managed: boolean
  created_at: string | null
}

export interface Tenant {
  id: number
  slug: string
  name: string
  subdomain: string
  custom_domain: string | null
  logo_url: string | null
  admin_name: string
  admin_email: string
  contact_phone: string
  country: string
  notes: string
  plan: Plan | null
  subscription_start: string | null
  subscription_end: string | null
  subscription_expired: boolean
  storage_limit_mb: number | null
  effective_storage_limit_mb: number | null
  status: TenantStatus
  status_reason: string
  maintenance_mode: boolean
  provisioning_status: ProvisioningStatus
  provisioned_at: string | null
  is_primary: boolean
  block_reason: string | null
  database: TenantDatabase | null
  workspace_url: string
  usage: Usage | null
  created_at: string
  updated_at: string
}

export interface AuditEntry {
  id: number
  developer_email: string
  action: string
  tenant_slug: string
  target: string
  reason: string
  details: Record<string, unknown>
  success: boolean
  ip_address: string | null
  user_agent: string
  created_at: string
}

export type VisitStatus = "pending" | "active" | "closed" | "unused"

/** One visit of a developer to a company's workspace. */
export interface WorkspaceVisit {
  id: number
  developer_email: string
  tenant_slug: string
  tenant_name: string
  reason: string
  status: VisitStatus
  created_at: string
  opened_at: string | null
  expires_at: string | null
  last_seen_at: string | null
  ended_at: string | null
  end_reason: string
  change_count: number
  ip_address: string | null
  user_agent: string
}

export interface WorkspaceVisitDetail extends WorkspaceVisit {
  actions: { id: number; action: string; target: string; success: boolean; status: number | null; created_at: string }[]
}

export interface Backup {
  id: number
  kind: "manual" | "scheduled" | "pre_restore" | "pre_delete"
  status: "running" | "completed" | "failed"
  include_media: boolean
  size_bytes: number
  database_sha256: string
  media_sha256: string
  error: string
  note: string
  created_by_email: string | null
  created_at: string
  completed_at: string | null
  restored_at: string | null
}

export interface StorageRow {
  slug: string
  name: string
  database_bytes: number
  file_bytes: number
  total_bytes: number
  storage_limit_mb: number | null
  usage_percent: number | null
  level?: "warning" | "critical"
}

export interface DashboardData {
  companies: {
    total: number; active: number; suspended: number; inactive: number
    provisioning: number; failed: number; maintenance: number
  }
  records: { users: number; staff: number; leads: number; applications: number }
  storage: {
    database_bytes: number; file_bytes: number; documents_bytes: number; images_bytes: number
    other_files_bytes: number; allocated_mb: number; top: StorageRow[]; alerts: StorageRow[]
    last_collected_at: string | null
  }
  subscriptions: {
    expired: number
    expiring_soon: { slug: string; name: string; subscription_end: string }[]
    plans: { plan: string; count: number }[]
  }
  registrations_by_month: { month: string; count: number }[]
  recent_companies: Tenant[]
  recent_activity: AuditEntry[]
  health: {
    control_db: { ok: boolean; latency_ms?: number; error?: string; engine: string }
    disk: { total_bytes: number; used_bytes: number; free_bytes: number }
    load_average: number[] | null
    memory: { total_bytes: number; available_bytes: number } | null
  }
}

export interface DbHealth {
  ok: boolean
  latency_ms?: number
  error?: string
  engine?: string
  pending_migrations?: string[]
  pending_migrations_error?: string
}

export interface HealthData {
  server: {
    python: string; django: string; platform: string; cpu_count: number | null
    load_average: number[] | null
    memory: { total_bytes: number; available_bytes: number } | null
    disk: { total_bytes: number; used_bytes: number; free_bytes: number }
    debug: boolean
    control_db: DbHealth
  }
  companies: ({ slug: string; name: string; status: TenantStatus } & DbHealth)[]
}

export interface DatasetPage {
  dataset: string
  columns: string[]
  rows: Record<string, unknown>[]
  count: number
  page: number
  page_size: number
}

export interface TeamMember {
  id: number
  email: string
  full_name: string
  role: string
  extra_permissions: string[]
  permissions: string[]
  is_active: boolean
  mfa_enabled: boolean
  last_login_at: string | null
  last_login_ip: string | null
  locked_until: string | null
  created_at: string
}

export interface PermissionCatalog {
  permissions: Record<string, string>
  roles: Record<string, string[]>
}

// -- security center ----------------------------------------------------------

export interface SecurityPolicy {
  max_failed_logins: number
  lockout_minutes: number
  password_min_length: number
  require_mfa: boolean
  alert_failed_logins: number
}

export interface LoginAttempt {
  id: number
  identifier: string
  user_id: number | null
  success: boolean
  reason: string
  reason_label: string
  portal: string
  ip_address: string | null
  user_agent: string
  created_at: string
}

export interface CompanyStaffSecurity {
  id: number
  email: string
  username: string
  name: string
  role: "admin" | "sub_admin" | "counselor"
  is_active: boolean
  last_login: string | null
  locked: boolean
  locked_manually: boolean
  locked_until: string | null
  lock_reason: string
  failed_login_count: number
  mfa_enabled: boolean
  sessions: number
  last_failed_at: string | null
}

export interface CompanySecurity {
  policy: SecurityPolicy
  policy_defaults: SecurityPolicy
  policy_limits: Record<string, [number, number]>
  stats: {
    failed_24h: number
    failed_7d: number
    success_24h: number
    failed_ips_24h: number
    staff_total: number
    locked_now: number
    mfa_enabled: number
    active_sessions: number
  }
  top_failed_ips: { ip_address: string; count: number }[]
  daily: { date: string; ok: number; failed: number }[]
  users: CompanyStaffSecurity[]
  recent_attempts: LoginAttempt[]
}

export type AlertSeverity = "critical" | "warning" | "info"

export interface SecurityAlert {
  id: number
  kind: string
  severity: AlertSeverity
  title: string
  message: string
  tenant_slug: string
  details: Record<string, unknown>
  occurrences: number
  emailed: boolean
  created_at: string
  last_seen_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
  acknowledged_note: string
}

export type AlertCounts = Record<AlertSeverity, number>

export interface Announcement {
  id: number
  title: string
  message: string
  level: "info" | "success" | "warning" | "maintenance"
  audience: "all_staff" | "admins"
  all_companies: boolean
  tenants: string[]
  link_url: string
  link_label: string
  starts_at: string
  ends_at: string | null
  dismissible: boolean
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  live: boolean
}

// website requests (demo requests and plan enquiries from the marketing site)
export type InquiryStatus = "new" | "contacted" | "demo_scheduled" | "won" | "lost" | "spam"
export type InquiryKind = "demo" | "plan"

export interface Inquiry {
  id: number
  kind: InquiryKind
  kind_label: string
  status: InquiryStatus
  status_label: string
  name: string
  company: string
  email: string
  phone: string
  team_size: string
  plan_name: string
  plan_code: string
  billing: "" | "monthly" | "yearly"
  message: string
  notes: string
  assigned_to: number | null
  assigned_to_name: string | null
  handled_by_name: string | null
  handled_at: string | null
  page_url: string
  ip_address: string | null
  created_at: string
  updated_at: string
}

export interface InquiryList {
  count: number
  counts: Record<InquiryStatus, number>
  assignees: { id: number; name: string }[]
  results: Inquiry[]
}
