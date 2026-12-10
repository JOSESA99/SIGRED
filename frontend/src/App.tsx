import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Boxes,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  GitCompareArrows,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  Moon,
  Network,
  Pencil,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Sun,
  Users,
} from 'lucide-react'
import { apiErrorMessage } from './apiErrors'
import sigredLogo from './assets/logo-sigred.png'
import { matchesDeviceStatusFilter } from './inventoryFilters'
import { togglePermissionSelection } from './rolePermissionSelection'
import './App.css'

type User = {
  id: number
  username: string
  first_name: string
  last_name: string
  is_superuser: boolean
  is_staff: boolean
  can_view_inventory: boolean
  can_add_devices: boolean
  can_change_devices: boolean
  can_manage_catalogs?: boolean
  catalog_permissions?: Partial<Record<CatalogKind, { can_add: boolean; can_change: boolean }>>
  can_view_backups: boolean
  can_add_backuppolicy: boolean
  can_change_backuppolicy: boolean
  can_view_runs: boolean
  can_execute_backups: boolean
  can_view_configversions: boolean
  can_add_configcomparisons: boolean
  can_view_recoveryplans: boolean
  can_add_recoveryplans: boolean
  can_approve_recoveryplans: boolean
  can_execute_recoveryplans: boolean
  can_view_users: boolean
  can_add_users: boolean
  can_change_users: boolean
  can_view_roles: boolean
  can_add_roles: boolean
  can_change_roles: boolean
  can_delete_roles: boolean
  can_view_credential_profiles: boolean
  can_add_credential_profiles: boolean
  can_change_credential_profiles: boolean
  can_view_backup_settings: boolean
  can_change_backup_settings: boolean
  oxidized_enabled: boolean
}

type Theme = 'light' | 'dark'

type ManagedUser = {
  id: number
  username: string
  first_name: string
  last_name: string
  email: string
  is_active: boolean
  is_staff: boolean
  is_superuser: boolean
  last_login: string | null
  groups: { id: number; name: string }[]
}

type ManagedRole = {
  id: number
  name: string
  member_count: number
  is_protected: boolean
  permission_ids: number[]
}

type CredentialProfile = {
  id: number
  name: string
  purpose: string
  auth_type: string
  storage_reference: string
  is_active: boolean
  notes: string
  created_at: string
  updated_at: string
}

type BackupSettings = {
  key: string
  retention_max_versions: number
  retention_days: number
  max_retries: number
  failure_notification_email: string
  updated_at: string
}

type BackupSettingsFormValues = Pick<BackupSettings,
  'retention_max_versions' | 'retention_days' | 'max_retries' | 'failure_notification_email'
>
type CredentialProfileValues = Omit<CredentialProfile, 'id' | 'created_at' | 'updated_at'>

type ManagedPermission = {
  id: number
  name: string
  codename: string
  app_label: string
  model: string
}

type InventoryDevice = {
  id: number
  name: string
  hostname: string
  management_ip: string | null
  status: string
  criticality: string
  device_type: string
  is_demo: boolean
  serial_number: string
  asset_code: string
  unit_id: number
  location_id: number | null
  vendor_id: number | null
  model_id: number | null
  description: string
  unit__name: string
  location__name: string | null
  vendor__name: string | null
  model__name: string | null
}

type Choice = { value: string; label: string }
type NamedOption = { id: number; name: string }
type CatalogKind = 'units' | 'locations' | 'vendors' | 'models'
type InventoryView = 'devices' | CatalogKind
type CatalogPayload = Record<string, string | boolean | number | null>
type CatalogRecord = {
  id: number
  name: string
  is_active: boolean
  code?: string | null
  unit_type?: string
  unit?: number
  location_type?: string
  parent?: number | null
  description?: string
  website?: string
  vendor?: number
  device_family?: string
  device_type?: string
  notes?: string
}
type UnitOption = NamedOption & {
  code: string | null
  unit_type: string
  parent_id: number | null
  parent__name: string | null
}
type LocationOption = NamedOption & {
  unit_id: number
  unit__name: string
  location_type: string
  parent_id: number | null
  parent__name: string | null
  description: string
}
type VendorOption = NamedOption & { website: string }
type ModelOption = NamedOption & {
  vendor_id: number
  vendor__name: string
  device_family: string
  device_type: string
}
type DeviceOptions = {
  units: UnitOption[]
  locations: LocationOption[]
  vendors: VendorOption[]
  models: ModelOption[]
  device_types: Choice[]
  statuses: Choice[]
  criticalities: Choice[]
  unit_types: Choice[]
  location_types: Choice[]
}

const inventoryViews: { id: InventoryView; label: string; description: string }[] = [
  { id: 'units', label: 'Unidades institucionales', description: 'Facultades, oficinas y otras unidades de la universidad.' },
  { id: 'locations', label: 'Ubicaciones', description: 'Edificios, ambientes y espacios donde se ubican los dispositivos.' },
  { id: 'vendors', label: 'Fabricantes', description: 'Fabricantes disponibles para los modelos de dispositivos.' },
  { id: 'models', label: 'Modelos', description: 'Modelos y tipos de equipos registrados por fabricante.' },
  { id: 'devices', label: 'Dispositivos', description: 'Equipos registrados para respaldos y monitoreo.' },
]
const catalogAddLabels: Record<CatalogKind, string> = {
  units: 'unidad',
  locations: 'ubicación',
  vendors: 'fabricante',
  models: 'modelo',
}
const credentialPurposeLabels: Record<string, string> = {
  backup: 'Respaldos',
  monitoring: 'Monitoreo',
  admin: 'Administración',
  api: 'API',
}
const credentialAuthTypeLabels: Record<string, string> = {
  ssh_password: 'SSH con contraseña (referencia)',
  ssh_key: 'SSH con llave (referencia)',
  snmp_v2: 'SNMP v2 (referencia)',
  snmp_v3: 'SNMP v3 (referencia)',
  api_token: 'Token API (referencia)',
  other: 'Otro',
}

type DeviceFormValues = {
  name: string
  hostname: string
  management_ip: string
  serial_number: string
  asset_code: string
  unit: string
  location: string
  vendor: string
  model: string
  device_type: string
  status: string
  criticality: string
  description: string
  is_demo: boolean
}

type BackupSchedule = {
  id?: number
  frequency: string
  cron_expression: string
  timezone: string
  next_run_at: string | null
  is_active: boolean
}

type BackupDeviceOption = {
  id: number
  name: string
  hostname: string
  status: string
  is_demo: boolean
}

type Policy = {
  id: number
  name: string
  description: string
  is_active: boolean
  default_retry_count: number
  default_timeout_seconds: number
  assignment_count: number
  run_count: number
  device_ids: number[]
  devices: { id: number; name: string; is_demo: boolean; enabled: boolean }[]
  is_demo: boolean
  has_demo_devices: boolean
  schedules: BackupSchedule[]
}

type BackupRun = {
  id: number
  policy_id: number
  policy_name: string
  status: string
  trigger_type: string
  summary: string
  created_at: string
  started_at: string | null
  finished_at: string | null
  is_demo: boolean
  attempts: {
    id: number
    device_id: number
    device_name: string
    is_demo: boolean
    status: string
    attempt_number: number
    started_at: string | null
    finished_at: string | null
    error_code: string
    error_message: string
    oxidized_node_ref: string
    oxidized_version_ref: string
  }[]
}

type ConfigVersion = {
  id: number
  device_id: number
  device_name: string
  device_is_demo: boolean
  source: string
  external_ref: string
  collected_at: string
  checksum: string
  size_bytes: number | null
  notes: string
  is_demo: boolean
}

type RecoveryPlan = {
  id: number
  device_id: number
  device_name: string
  is_demo: boolean
  config_version_id: number
  config_version_ref: string
  reason: string
  status: string
  requested_by: string
  approved_by: string | null
  created_at: string
  approved_at: string | null
  executed_at: string | null
}

type BackupView = 'policies' | 'runs' | 'versions' | 'comparisons' | 'recovery'

type BackupScheduleFormValue = Omit<BackupSchedule, 'next_run_at'> & { next_run_at: string }

type BackupPolicyFormValues = {
  name: string
  description: string
  is_active: boolean
  default_retry_count: number
  default_timeout_seconds: number
  device_ids: number[]
  schedules: BackupScheduleFormValue[]
}

const backupFrequencyLabels: Record<string, string> = {
  manual: 'Manual',
  daily: 'Diaria',
  weekly: 'Semanal',
  monthly: 'Mensual',
  cron: 'Expresión cron',
}

const statusLabels: Record<string, string> = {
  active: 'Activo',
  planned: 'Planificado',
  maintenance: 'Mantenimiento',
  retired: 'Retirado',
  unknown: 'Desconocido',
  pending: 'Pendiente',
  draft: 'Borrador',
  pending_approval: 'Pendiente de aprobación',
  approved: 'Aprobado',
  executed: 'Ejecutado',
  rejected: 'Rechazado',
  running: 'En cola / ejecución',
  success: 'Exitosa',
  partial: 'Parcial',
  failed: 'Fallida',
  canceled: 'Cancelada',
  skipped: 'Omitido',
  manual: 'Manual',
  scheduled: 'Programada',
  retry: 'Reintento',
  external: 'Externa',
}
const deviceTypeLabels: Record<string, string> = {
  switch: 'Switch',
  router: 'Router',
  firewall: 'Firewall',
  access_point: 'Punto de acceso',
  network_server: 'Servidor de red',
  other: 'Otro',
}
const criticalityLabels: Record<string, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  critical: 'Crítica',
}

class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function csrfToken() {
  const match = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : ''
}

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.method && options.method !== 'GET') {
    headers.set('X-CSRFToken', csrfToken())
  }
  headers.set('Accept', 'application/json')
  if (options.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  })
  const contentType = response.headers.get('content-type') || ''
  const data = await response.json().catch(() => undefined)
  if (!response.ok) {
    throw new ApiError(apiErrorMessage(data, response.status, path), response.status)
  }
  if (response.status === 204) return undefined as T
  if (!contentType.toLowerCase().includes('application/json') || data === undefined) {
    throw new ApiError(
      `El backend devolvió una respuesta no JSON al consultar ${path} (HTTP ${response.status}). Verifica la ruta de la API de SIGRED.`,
      response.status,
    )
  }
  return data as T
}

function catalogRecordsFromOptions(kind: CatalogKind, options: DeviceOptions): CatalogRecord[] {
  if (kind === 'units') {
    return options.units.map((unit) => ({
      id: unit.id,
      name: unit.name,
      is_active: true,
      code: unit.code,
      unit_type: unit.unit_type,
      parent: unit.parent_id,
    }))
  }
  if (kind === 'locations') {
    return options.locations.map((location) => ({
      id: location.id,
      name: location.name,
      is_active: true,
      unit: location.unit_id,
      location_type: location.location_type,
      parent: location.parent_id,
      description: location.description,
    }))
  }
  if (kind === 'vendors') {
    return options.vendors.map((vendor) => ({
      id: vendor.id,
      name: vendor.name,
      is_active: true,
      website: vendor.website,
    }))
  }
  return options.models.map((model) => ({
    id: model.id,
    name: model.name,
    is_active: true,
    vendor: model.vendor_id,
    device_family: model.device_family,
    device_type: model.device_type,
  }))
}

async function loadCatalogRecords(kind: CatalogKind, options?: DeviceOptions) {
  try {
    const result = await api<{ catalogs: CatalogRecord[] }>(`/api/inventory/catalogs/${kind}/`)
    return { records: result.catalogs, usingLegacyApi: false }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 405) throw error
    const catalogOptions = options ?? await api<DeviceOptions>('/api/inventory/options/')
    return {
      records: catalogRecordsFromOptions(kind, catalogOptions),
      usingLegacyApi: true,
    }
  }
}

function canAddCatalog(user: User, kind: CatalogKind) {
  return user.catalog_permissions?.[kind]?.can_add ?? user.can_manage_catalogs ?? false
}

function canEditCatalog(user: User, kind: CatalogKind) {
  return user.catalog_permissions?.[kind]?.can_change ?? user.can_manage_catalogs ?? false
}

function PasswordField({ id, label, value, onChange, autoComplete, visible, onToggle, required = false, wide = false }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  visible: boolean
  onToggle: () => void
  required?: boolean
  wide?: boolean
}) {
  return (
    <div className={`password-field${wide ? ' wide-field' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="password-input-wrap">
        <input
          id={id}
          className="password-control"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={required}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          className="password-visibility-toggle"
          type="button"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          onClick={onToggle}
        >{visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button>
      </div>
    </div>
  )
}

function Login({ onLogin, initialError }: { onLogin: (user: User) => void; initialError: string }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState(initialError)
  const [loading, setLoading] = useState(false)
  const [csrfReady, setCsrfReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    api('/api/csrf/')
      .then(() => { if (!cancelled) setCsrfReady(true) })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo preparar el inicio de sesión.')
        }
      })
    return () => { cancelled = true }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const user = await api<User>('/api/auth/login/', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      onLogin(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <img className="login-logo" src={sigredLogo} alt="Isotipo SIGRED" />
        <p className="eyebrow">UNSM - OTI</p>
        <h1>SIGRED</h1>
        <p className="login-subtitle">Sistema de Gestión de Red</p>
        <form onSubmit={submit}>
          <label htmlFor="username">Usuario</label>
          <input id="username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" />
          <PasswordField
            id="login-password"
            label="Contraseña"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            visible={passwordVisible}
            onToggle={() => setPasswordVisible((visible) => !visible)}
          />
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" type="submit" disabled={loading || !csrfReady}>
            {loading ? 'Ingresando...' : csrfReady ? 'Iniciar sesión' : 'Conectando...'}
          </button>
        </form>
      </section>
    </main>
  )
}

function AppShell({ user, theme, onToggleTheme, onLogout }: {
  user: User
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onLogout: () => void
}) {
  const [section, setSection] = useState<'overview' | 'inventory' | 'backups' | 'administration' | 'settings'>('overview')
  const [inventoryView, setInventoryView] = useState<InventoryView>('devices')
  const [adminView, setAdminView] = useState<'users' | 'roles'>(user.can_view_users ? 'users' : 'roles')
  const [backupView, setBackupView] = useState<BackupView>(() => {
    if (user.can_view_backups) return 'policies'
    if (user.can_view_runs) return 'runs'
    if (user.can_view_configversions) return 'versions'
    if (user.can_view_recoveryplans) return 'recovery'
    return 'policies'
  })
  const [inventoryMenuOpen, setInventoryMenuOpen] = useState(false)
  const [securityMenuOpen, setSecurityMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [devices, setDevices] = useState<InventoryDevice[]>([])
  const [deviceFilters, setDeviceFilters] = useState({
    status: 'not_retired',
    type: '',
    criticality: '',
    unit: '',
    vendor: '',
    demo: '',
  })
  const [policies, setPolicies] = useState<Policy[]>([])
  const [runs, setRuns] = useState<BackupRun[]>([])
  const [backupDevices, setBackupDevices] = useState<BackupDeviceOption[]>([])
  const [totals, setTotals] = useState({ total: 0, active: 0, demo: 0 })
  const [loading, setLoading] = useState(true)
  const [busyPolicy, setBusyPolicy] = useState<number | null>(null)
  const [deviceOptions, setDeviceOptions] = useState<DeviceOptions | null>(null)
  const [catalogRecords, setCatalogRecords] = useState<CatalogRecord[]>([])
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const [showDeviceForm, setShowDeviceForm] = useState(false)
  const [editingDevice, setEditingDevice] = useState<InventoryDevice | null>(null)
  const [selectedDevice, setSelectedDevice] = useState<InventoryDevice | null>(null)
  const [catalogForm, setCatalogForm] = useState<{ kind: CatalogKind; record?: CatalogRecord } | null>(null)
  const [policyForm, setPolicyForm] = useState<Policy | 'new' | null>(null)
  const [policyFormError, setPolicyFormError] = useState('')
  const [selectedRun, setSelectedRun] = useState<BackupRun | null>(null)
  const [savingDevice, setSavingDevice] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profileMenuOpen) return
    function closeMenuOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
        setProfileMenuOpen(false)
      }
    }
    function closeMenuOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    document.addEventListener('keydown', closeMenuOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      document.removeEventListener('keydown', closeMenuOnEscape)
    }
  }, [profileMenuOpen])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [inventory, deviceData, policyData, runData, backupDeviceData] = await Promise.all([
          user.can_view_inventory
            ? api<{ totals: typeof totals }>('/api/inventory/summary/')
            : Promise.resolve({ totals: { total: 0, active: 0, demo: 0 } }),
          user.can_view_inventory
            ? api<{ devices: InventoryDevice[] }>('/api/inventory/devices/')
            : Promise.resolve({ devices: [] }),
          user.can_view_backups
            ? api<{ policies: Policy[] }>('/api/backups/policies/')
            : Promise.resolve({ policies: [] }),
          user.can_view_runs
            ? api<{ runs: BackupRun[] }>('/api/backups/runs/')
            : Promise.resolve({ runs: [] }),
          user.can_view_backups
            ? api<{ devices: BackupDeviceOption[] }>('/api/backups/devices/')
            : Promise.resolve({ devices: [] }),
        ])
        if (!cancelled) {
          setTotals(inventory.totals)
          setDevices(deviceData.devices)
          setPolicies(policyData.policies)
          setRuns(runData.runs)
          setBackupDevices(backupDeviceData.devices)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar los datos.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [user.can_view_inventory, user.can_view_backups, user.can_view_runs])

  useEffect(() => {
    if (section !== 'inventory' || !user.can_view_inventory) return
    let cancelled = false
    api<DeviceOptions>('/api/inventory/options/')
      .then((options) => {
        if (!cancelled) setDeviceOptions(options)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar los catálogos.')
      })
    return () => { cancelled = true }
  }, [section, user.can_view_inventory])

  useEffect(() => {
    if (section !== 'inventory' || inventoryView === 'devices' || !user.can_view_inventory) return
    let cancelled = false
    loadCatalogRecords(inventoryView)
      .then(({ records, usingLegacyApi }) => {
        if (!cancelled) {
          setCatalogRecords(records)
          if (usingLegacyApi) {
            setError('La VM tiene una API anterior: se muestran solo registros activos. Actualiza el backend para ver y reactivar registros inactivos.')
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.')
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false)
      })
    return () => { cancelled = true }
  }, [section, inventoryView, user.can_view_inventory])

  const visibleDevices = devices.filter((device) =>
    `${device.name} ${device.hostname} ${device.management_ip ?? ''} ${device.serial_number} ${device.asset_code}`
      .toLowerCase()
      .includes(search.toLowerCase())
    && matchesDeviceStatusFilter(device.status, deviceFilters.status)
    && (section !== 'inventory' || (
        (!deviceFilters.type || device.device_type === deviceFilters.type)
      && (!deviceFilters.criticality || device.criticality === deviceFilters.criticality)
      && (!deviceFilters.unit || String(device.unit_id) === deviceFilters.unit)
      && (!deviceFilters.vendor || String(device.vendor_id ?? '') === deviceFilters.vendor)
      && (!deviceFilters.demo || String(device.is_demo) === deviceFilters.demo)
    )),
  )

  async function logout() {
    try {
      await api('/api/auth/logout/', { method: 'POST' })
      onLogout()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la sesión.')
    }
  }

  async function triggerPolicy(policyId: number) {
    const policy = policies.find((item) => item.id === policyId)
    if (!policy) return
    const simulation = policy.is_demo
    if (simulation) {
      if (!window.confirm('Esta política solo tiene dispositivos DEMO. ¿Crear una ejecución simulada? No se contactará a Oxidized ni a equipos reales.')) return
    } else if (!window.confirm('¿Solicitar a Oxidized una captura para los dispositivos habilitados de esta política?')) {
      return
    }
    setBusyPolicy(policyId)
    setError('')
    try {
      const result = await api<{ run: BackupRun }>(`/api/backups/policies/${policyId}/runs/`, {
        method: 'POST',
        body: JSON.stringify({ mode: simulation ? 'simulation' : 'manual' }),
      })
      setRuns((current) => [result.run, ...current.filter((run) => run.id !== result.run.id)].slice(0, 100))
      setPolicies((current) => current.map((policy) => policy.id === policyId ? { ...policy, run_count: policy.run_count + 1 } : policy))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo solicitar la captura.')
    } finally {
      setBusyPolicy(null)
    }
  }

  async function saveBackupPolicy(values: BackupPolicyFormValues, policyId?: number) {
    setSavingDevice(true)
    setPolicyFormError('')
    setError('')
    try {
      const result = await api<{ policy: Policy }>(
        `/api/backups/policies/${policyId ? `${policyId}/` : ''}`,
        {
          method: policyId ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...values,
            schedules: values.schedules.map((schedule) => ({
              ...schedule,
              next_run_at: schedule.next_run_at
                ? new Date(schedule.next_run_at).toISOString()
                : null,
            })),
          }),
        },
      )
      setPolicies((current) => policyId
        ? current.map((policy) => policy.id === policyId ? result.policy : policy)
        : [...current, result.policy].sort((a, b) => a.name.localeCompare(b.name)))
      setPolicyForm(null)
    } catch (err) {
      setPolicyFormError(err instanceof Error ? err.message : 'No se pudo guardar la política.')
    } finally {
      setSavingDevice(false)
    }
  }

  async function setPolicyActive(policy: Policy) {
    setSavingDevice(true)
    setError('')
    try {
      const result = await api<{ policy: Policy }>(`/api/backups/policies/${policy.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !policy.is_active }),
      })
      setPolicies((current) => current.map((item) => item.id === policy.id ? result.policy : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado de la política.')
    } finally {
      setSavingDevice(false)
    }
  }

  async function openDeviceForm(device?: InventoryDevice) {
    setError('')
    try {
      const options = await api<DeviceOptions>('/api/inventory/options/')
      setDeviceOptions(options)
      setEditingDevice(device ?? null)
      setShowDeviceForm(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las opciones del inventario.')
    }
  }

  function openDeviceDetails(device: InventoryDevice) {
    setSelectedDevice(device)
  }

  function openFailedDevice(deviceId: number) {
    const device = devices.find((item) => item.id === deviceId)
    if (!device) return
    setSection('inventory')
    setInventoryView('devices')
    setSelectedDevice(device)
  }

  async function openCatalogForm(kind: CatalogKind, record?: CatalogRecord) {
    setError('')
    try {
      const options = await api<DeviceOptions>('/api/inventory/options/')
      setDeviceOptions(options)
      setCatalogForm({ kind, record })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los catálogos.')
    }
  }

  async function saveCatalog(kind: CatalogKind, values: CatalogPayload, objectId?: number) {
    setSavingDevice(true)
    setError('')
    try {
      await api(`/api/inventory/catalogs/${kind}/${objectId ? `${objectId}/` : ''}`, {
        method: objectId ? 'PATCH' : 'POST',
        body: JSON.stringify(values),
      })
      const options = await api<DeviceOptions>('/api/inventory/options/')
      const result = await loadCatalogRecords(kind, options)
      setDeviceOptions(options)
      setCatalogRecords(result.records)
      if (result.usingLegacyApi) {
        setError('El cambio se guardó, pero la VM tiene una API anterior y solo se muestran registros activos. Actualiza el backend para ver y reactivar registros inactivos.')
      }
      setCatalogForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el catálogo.')
    } finally {
      setSavingDevice(false)
    }
  }

  async function deactivateCatalog(kind: CatalogKind, record: CatalogRecord) {
    if (!window.confirm(`¿Desactivar "${record.name}"? El registro se conservará y podrás consultarlo con el filtro de inactivos.`)) return
    await saveCatalog(kind, { is_active: false }, record.id)
  }

  async function deactivateDevice(device: InventoryDevice) {
    if (device.status === 'retired') return
    if (!window.confirm(`¿Desactivar "${device.name}"? Su estado operativo cambiará a "Retirado". El registro y su historial se conservarán.`)) return
    setSavingDevice(true)
    setError('')
    try {
      await api(`/api/inventory/devices/${device.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'retired' }),
      })
      setDevices((current) => current.map((item) => item.id === device.id ? { ...item, status: 'retired' } : item))
      if (device.status === 'active') setTotals((current) => ({ ...current, active: Math.max(0, current.active - 1) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desactivar el dispositivo.')
    } finally {
      setSavingDevice(false)
    }
  }

  async function createDevice(values: DeviceFormValues, deviceId?: number, changedFields?: Array<keyof DeviceFormValues>) {
    setSavingDevice(true)
    setError('')
    try {
      const fields: Array<keyof DeviceFormValues> = deviceId
        ? changedFields || []
        : Object.keys(values) as Array<keyof DeviceFormValues>
      const payload: Record<string, string | boolean | number | null> = {}
      for (const field of fields) {
        const value = values[field]
        if (['unit', 'location', 'vendor', 'model'].includes(field)) {
          payload[field] = value ? Number(value) : null
        } else if (['management_ip', 'serial_number', 'asset_code'].includes(field)) {
          payload[field] = typeof value === 'string' ? value || null : value
        } else {
          payload[field] = value
        }
      }
      await api(`/api/inventory/devices/${deviceId ? `${deviceId}/` : ''}`, {
        method: deviceId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      })
      const [inventory, deviceData] = await Promise.all([
        api<{ totals: typeof totals }>('/api/inventory/summary/'),
        api<{ devices: InventoryDevice[] }>('/api/inventory/devices/'),
      ])
      setTotals(inventory.totals)
      setDevices(deviceData.devices)
      setShowDeviceForm(false)
      setEditingDevice(null)
      setSection('inventory')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el dispositivo.')
    } finally {
      setSavingDevice(false)
    }
  }

  function openInventoryView(view: InventoryView) {
    if (section !== 'inventory' || view !== inventoryView) setLoadingCatalog(view !== 'devices')
    setInventoryView(view)
    setInventoryMenuOpen(true)
    setSection('inventory')
  }

  function openAdministrationView(view: 'users' | 'roles') {
    setAdminView(view)
    setSecurityMenuOpen(true)
    setSection('administration')
  }

  const currentInventoryView = inventoryViews.find((view) => view.id === inventoryView) ?? inventoryViews[0]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo" src={sigredLogo} alt="" />
          <div className="brand-copy"><strong>SIGRED</strong><span>OTI · UNSM</span></div>
        </div>
        <nav className="sidebar-nav" aria-label="Navegación principal">
          <button className={section === 'overview' ? 'active' : ''} onClick={() => setSection('overview')}><LayoutDashboard size={19} />Resumen</button>
          {user.can_view_inventory && <div className="sidebar-menu-group">
            <button
              className={`sidebar-group-toggle ${section === 'inventory' ? 'active' : ''}`}
              type="button"
              aria-expanded={inventoryMenuOpen}
              aria-controls="inventory-submenu"
              onClick={() => {
                setInventoryMenuOpen((open) => !open)
                if (section !== 'inventory' && inventoryView !== 'devices') setLoadingCatalog(true)
                setSection('inventory')
              }}
            ><Boxes size={19} /><span>Inventario</span>{inventoryMenuOpen ? <ChevronDown className="group-chevron" size={16} /> : <ChevronRight className="group-chevron" size={16} />}</button>
            <div className="sidebar-subnav" id="inventory-submenu" hidden={!inventoryMenuOpen}>
              {inventoryViews.map((view) => <button
                key={view.id}
                className={section === 'inventory' && inventoryView === view.id ? 'active' : ''}
                type="button"
                aria-current={section === 'inventory' && inventoryView === view.id ? 'page' : undefined}
                onClick={() => openInventoryView(view.id)}
              >{view.label}</button>)}
            </div>
          </div>}
          <button className={section === 'backups' ? 'active' : ''} onClick={() => setSection('backups')} disabled={!user.can_view_backups && !user.can_view_runs && !user.can_view_configversions && !user.can_view_recoveryplans}><History size={19} />Respaldos</button>
          {(user.can_view_users || user.can_view_roles) && <div className="sidebar-menu-group">
            <button
              className={`sidebar-group-toggle ${section === 'administration' ? 'active' : ''}`}
              type="button"
              aria-expanded={securityMenuOpen}
              aria-controls="security-submenu"
              onClick={() => {
                setSecurityMenuOpen((open) => !open)
                setSection('administration')
              }}
            ><Shield size={19} /><span>Seguridad</span>{securityMenuOpen ? <ChevronDown className="group-chevron" size={16} /> : <ChevronRight className="group-chevron" size={16} />}</button>
            <div className="sidebar-subnav" id="security-submenu" hidden={!securityMenuOpen}>
              {user.can_view_users && <button
                className={section === 'administration' && adminView === 'users' ? 'active' : ''}
                type="button"
                aria-current={section === 'administration' && adminView === 'users' ? 'page' : undefined}
                onClick={() => openAdministrationView('users')}
              ><Users size={15} />Usuarios</button>}
              {user.can_view_roles && <button
                className={section === 'administration' && adminView === 'roles' ? 'active' : ''}
                type="button"
                aria-current={section === 'administration' && adminView === 'roles' ? 'page' : undefined}
                onClick={() => openAdministrationView('roles')}
              ><Shield size={15} />Roles</button>}
            </div>
          </div>}
        </nav>
        <div className="sidebar-footer">
          <button className={section === 'settings' ? 'active' : ''} onClick={() => setSection('settings')}><Settings size={19} />Configuración</button>
          <button onClick={logout}><LogOut size={19} />Cerrar sesión</button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={section === 'inventory' ? `Buscar ${currentInventoryView.label.toLowerCase()}...` : section === 'administration' ? 'Buscar en Seguridad...' : section === 'settings' ? 'Buscar en Configuración...' : 'Buscar dispositivo...'} /></div>
          <div className="header-actions">
            <button
              className="theme-toggle"
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-pressed={theme === 'dark'}
            >{theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}</button>
            <div className="user-menu" ref={profileMenuRef}>
              <button
                className="user-chip user-menu-trigger"
                type="button"
                aria-label={`Abrir perfil de ${user.first_name || user.username}`}
                aria-expanded={profileMenuOpen}
                aria-controls="profile-menu"
                onClick={() => setProfileMenuOpen((open) => !open)}
              >
                <div className="avatar">{(user.first_name || user.username).charAt(0).toUpperCase()}</div>
                <div><strong>{user.first_name || user.username}</strong><span>{user.is_superuser ? 'Administrador' : 'Usuario'}</span></div>
                <ChevronDown className="user-menu-chevron" size={15} aria-hidden="true" />
              </button>
              {profileMenuOpen && <div className="user-menu-popover" id="profile-menu">
                <div className="user-menu-meta"><strong>{user.first_name || user.username}</strong><span>{user.username}</span></div>
                <button
                  type="button"
                  className="user-menu-item"
                  onClick={() => {
                    setProfileMenuOpen(false)
                    setShowProfileModal(true)
                  }}
                ><Users size={17} aria-hidden="true" /><span>Mi perfil / Cambiar contraseña</span></button>
              </div>}
            </div>
          </div>
        </header>

        <div className="content">
          {error && <div className="error-banner">{error}</div>}
          {loading ? <div className="loading">Cargando información...</div> : (
            <>
              {section === 'overview' && (
                <>
                  <div className="page-heading"><div><p className="eyebrow">Panel general</p><h1>Resumen de infraestructura</h1></div><span className="environment">{totals.demo > 0 ? 'Datos DEMO' : 'SIGRED'}</span></div>
                  <section className="stats-grid">
                    <article><div className="stat-card-top"><span>Dispositivos</span><div className="stat-icon blue"><Boxes size={20} aria-hidden="true" /></div></div><strong>{totals.total}</strong><small>{totals.active} activos</small></article>
                    <article><div className="stat-card-top"><span>Políticas</span><div className="stat-icon green"><Shield size={20} aria-hidden="true" /></div></div><strong>{policies.length}</strong><small>{policies.filter((policy) => policy.is_active).length} activas</small></article>
                    <article><div className="stat-card-top"><span>Ejecuciones</span><div className="stat-icon amber"><History size={20} aria-hidden="true" /></div></div><strong>{policies.reduce((sum, policy) => sum + policy.run_count, 0)}</strong><small>historial registrado</small></article>
                    <article><div className="stat-card-top"><span>Datos demo</span><div className="stat-icon purple"><Network size={20} aria-hidden="true" /></div></div><strong>{totals.demo}</strong><small>marcados como demostración</small></article>
                  </section>
                  {user.can_view_inventory && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Inventario</p><h2>Dispositivos recientes</h2></div><button onClick={() => openInventoryView('devices')}>Ver todos <ChevronRight size={16} /></button></div><DeviceTable devices={visibleDevices.slice(0, 6)} canEdit={user.can_change_devices} saving={savingDevice} onEdit={openDeviceForm} onView={openDeviceDetails} onDeactivate={deactivateDevice} /></section>}
                  {user.can_view_runs && <RecentRuns runs={runs.slice(0, 5)} canViewDevices={user.can_view_inventory} onViewFailedDevice={openFailedDevice} onShowAll={() => setSection('backups')} />}
                </>
              )}
              {section === 'inventory' && <section className="panel full-panel inventory-panel">
                <nav className="inventory-tabs" aria-label="Submódulos del inventario">
                  {inventoryViews.map((view) => <button
                    key={view.id}
                    type="button"
                    aria-current={inventoryView === view.id ? 'page' : undefined}
                    className={inventoryView === view.id ? 'active' : ''}
                    onClick={() => openInventoryView(view.id)}
                  >{view.label}</button>)}
                </nav>
                <div className="panel-heading inventory-heading">
                  <div>
                    <p className="eyebrow">Inventario compartido / {currentInventoryView.label}</p>
                    <h1>{currentInventoryView.label}</h1>
                    <p className="section-description">{currentInventoryView.description}</p>
                  </div>
                  {inventoryView === 'devices'
                    ? user.can_add_devices && <button className="add-device-button" onClick={() => openDeviceForm()}><Plus size={17} />Agregar dispositivo</button>
                    : canAddCatalog(user, inventoryView) && <button className="add-device-button" onClick={() => openCatalogForm(inventoryView)}><Plus size={17} />Agregar {catalogAddLabels[inventoryView]}</button>}
                </div>
                {inventoryView === 'devices'
                  ? <>
                    <div className="filter-bar" aria-label="Filtros de dispositivos">
                      <select aria-label="Filtrar por estado" value={deviceFilters.status} onChange={(event) => setDeviceFilters((current) => ({ ...current, status: event.target.value }))}>
                        <option value="not_retired">Activos (no retirados)</option><option value="retired">Inactivos (retirados)</option><option value="">Todos los estados</option>
                        <optgroup label="Estado operativo">{(deviceOptions?.statuses ?? Object.entries(statusLabels).slice(0, 5).map(([value, label]) => ({ value, label }))).filter((choice) => choice.value !== 'retired').map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</optgroup>
                      </select>
                      <select aria-label="Filtrar por tipo" value={deviceFilters.type} onChange={(event) => setDeviceFilters((current) => ({ ...current, type: event.target.value }))}>
                        <option value="">Todos los tipos</option>
                        {deviceOptions?.device_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}
                      </select>
                      <select aria-label="Filtrar por criticidad" value={deviceFilters.criticality} onChange={(event) => setDeviceFilters((current) => ({ ...current, criticality: event.target.value }))}>
                        <option value="">Todas las criticidades</option>
                        {deviceOptions?.criticalities.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}
                      </select>
                      <select aria-label="Filtrar por unidad" value={deviceFilters.unit} onChange={(event) => setDeviceFilters((current) => ({ ...current, unit: event.target.value }))}>
                        <option value="">Todas las unidades</option>
                        {[...new Map(devices.map((device) => [device.unit_id, device.unit__name])).entries()].map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                      </select>
                      <select aria-label="Filtrar por fabricante" value={deviceFilters.vendor} onChange={(event) => setDeviceFilters((current) => ({ ...current, vendor: event.target.value }))}>
                        <option value="">Todos los fabricantes</option>
                        {[...new Map(devices.filter((device) => device.vendor_id !== null).map((device) => [device.vendor_id, device.vendor__name || 'Sin fabricante']))].map(([id, name]) => <option value={id ?? ''} key={id}>{name}</option>)}
                      </select>
                      <select aria-label="Filtrar datos de demostración" value={deviceFilters.demo} onChange={(event) => setDeviceFilters((current) => ({ ...current, demo: event.target.value }))}>
                        <option value="">Todos los registros</option><option value="false">Inventariados</option><option value="true">Demostración</option>
                      </select>
                    </div>
                    <DeviceTable devices={visibleDevices} canEdit={user.can_change_devices} saving={savingDevice} onEdit={openDeviceForm} onView={openDeviceDetails} onDeactivate={deactivateDevice} />
                  </>
                  : loadingCatalog
                    ? <div className="loading">Cargando catálogo...</div>
                    : deviceOptions
                      ? <CatalogTable
                        key={inventoryView}
                        kind={inventoryView}
                        records={catalogRecords}
                        options={deviceOptions}
                        search={search}
                        canEdit={canEditCatalog(user, inventoryView)}
                        saving={savingDevice}
                        onEdit={(record) => openCatalogForm(inventoryView, record)}
                        onDeactivate={(record) => void deactivateCatalog(inventoryView, record)}
                      />
                      : <div className="loading">Cargando catálogo...</div>}
              </section>}
              {section === 'backups' && <BackupPanel
                view={backupView}
                onViewChange={setBackupView}
                policies={policies}
                runs={runs}
                search={search}
                canViewPolicies={user.can_view_backups}
                canViewRuns={user.can_view_runs}
                canAddPolicy={user.can_add_backuppolicy}
                canChangePolicy={user.can_change_backuppolicy}
                canExecute={user.can_execute_backups}
                canViewVersions={user.can_view_configversions}
                canCompareVersions={user.can_view_configversions && user.can_add_configcomparisons}
                canViewRecoveryPlans={user.can_view_recoveryplans}
                canAddRecoveryPlans={user.can_add_recoveryplans && user.can_view_configversions}
                canApproveRecoveryPlans={user.can_approve_recoveryplans}
                canExecuteRecoveryPlans={user.can_execute_recoveryplans}
                oxidizedEnabled={user.oxidized_enabled}
                busyPolicy={busyPolicy}
                saving={savingDevice}
                onAddPolicy={() => { setPolicyFormError(''); setPolicyForm('new') }}
                onEditPolicy={(policy) => { setPolicyFormError(''); setPolicyForm(policy) }}
                onSetPolicyActive={(policy) => void setPolicyActive(policy)}
                onRunPolicy={(policyId) => void triggerPolicy(policyId)}
                onViewRun={setSelectedRun}
              />}
              {section === 'administration' && <AdministrationPanel key={adminView} user={user} search={search} view={adminView} />}
              {section === 'settings' && <ConfigurationPanel user={user} search={search} />}
            </>
          )}
        </div>
      </main>
      {showDeviceForm && deviceOptions && <DeviceForm device={editingDevice ?? undefined} options={deviceOptions} saving={savingDevice} onCancel={() => { setShowDeviceForm(false); setEditingDevice(null) }} onSubmit={createDevice} />}
      {catalogForm && deviceOptions && <CatalogForm key={`${catalogForm.kind}-${catalogForm.record?.id ?? 'new'}`} kind={catalogForm.kind} record={catalogForm.record} options={deviceOptions} saving={savingDevice} onCancel={() => setCatalogForm(null)} onSubmit={(values, id) => saveCatalog(catalogForm.kind, values, id)} />}
      {selectedDevice && <DeviceDetails
        device={selectedDevice}
        runs={runs}
        canViewRuns={user.can_view_runs}
        canEdit={user.can_change_devices}
        onClose={() => setSelectedDevice(null)}
        onEdit={(device) => { setSelectedDevice(null); void openDeviceForm(device) }}
      />}
      {policyForm && <BackupPolicyForm
        key={policyForm === 'new' ? 'new-policy' : `policy-${policyForm.id}`}
        policy={policyForm === 'new' ? undefined : policyForm}
        devices={backupDevices}
        saving={savingDevice}
        error={policyFormError}
        onCancel={() => setPolicyForm(null)}
        onSubmit={saveBackupPolicy}
      />}
      {selectedRun && <BackupRunDetails run={selectedRun} onClose={() => setSelectedRun(null)} />}
      {showProfileModal && <ProfilePasswordModal user={user} onClose={() => setShowProfileModal(false)} />}
    </div>
  )
}

function BackupPanel({ view, onViewChange, policies, runs, search, canViewPolicies, canViewRuns, canAddPolicy, canChangePolicy, canExecute, canViewVersions, canCompareVersions, canViewRecoveryPlans, canAddRecoveryPlans, canApproveRecoveryPlans, canExecuteRecoveryPlans, oxidizedEnabled, busyPolicy, saving, onAddPolicy, onEditPolicy, onSetPolicyActive, onRunPolicy, onViewRun }: {
  view: BackupView
  onViewChange: (view: BackupView) => void
  policies: Policy[]
  runs: BackupRun[]
  search: string
  canViewPolicies: boolean
  canViewRuns: boolean
  canAddPolicy: boolean
  canChangePolicy: boolean
  canExecute: boolean
  canViewVersions: boolean
  canCompareVersions: boolean
  canViewRecoveryPlans: boolean
  canAddRecoveryPlans: boolean
  canApproveRecoveryPlans: boolean
  canExecuteRecoveryPlans: boolean
  oxidizedEnabled: boolean
  busyPolicy: number | null
  saving: boolean
  onAddPolicy: () => void
  onEditPolicy: (policy: Policy) => void
  onSetPolicyActive: (policy: Policy) => void
  onRunPolicy: (policyId: number) => void
  onViewRun: (run: BackupRun) => void
}) {
  const searchValue = search.trim().toLowerCase()
  const visiblePolicies = policies.filter((policy) =>
    `${policy.name} ${policy.description}`.toLowerCase().includes(searchValue),
  )
  const visibleRuns = runs.filter((run) =>
    `${run.policy_name} ${run.summary} ${run.trigger_type} ${run.status}`
      .toLowerCase()
      .includes(searchValue)
    || run.attempts.some((attempt) =>
      `${attempt.device_name} ${attempt.error_message} ${attempt.error_code}`
        .toLowerCase()
        .includes(searchValue),
    ),
  )

  return (
    <section className="panel full-panel backup-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">Respaldos</p><h1>Políticas y ejecuciones</h1></div>
        {view === 'policies' && canViewPolicies && canAddPolicy && <button className="add-device-button" type="button" onClick={onAddPolicy}><Plus size={17} />Agregar política</button>}
      </div>
      <nav className="backup-tabs" aria-label="Vistas de respaldos">
        {canViewPolicies && <button type="button" className={view === 'policies' ? 'active' : ''} aria-current={view === 'policies' ? 'page' : undefined} onClick={() => onViewChange('policies')}>Políticas</button>}
        {canViewRuns && <button type="button" className={view === 'runs' ? 'active' : ''} aria-current={view === 'runs' ? 'page' : undefined} onClick={() => onViewChange('runs')}>Ejecuciones</button>}
        {canViewVersions && <button type="button" className={view === 'versions' ? 'active' : ''} aria-current={view === 'versions' ? 'page' : undefined} onClick={() => onViewChange('versions')}>Versiones</button>}
        {canCompareVersions && <button type="button" className={view === 'comparisons' ? 'active' : ''} aria-current={view === 'comparisons' ? 'page' : undefined} onClick={() => onViewChange('comparisons')}>Comparación</button>}
        {canViewRecoveryPlans && <button type="button" className={view === 'recovery' ? 'active' : ''} aria-current={view === 'recovery' ? 'page' : undefined} onClick={() => onViewChange('recovery')}>Recuperación</button>}
      </nav>
      {view === 'policies' && !oxidizedEnabled && <div className="info-banner backup-notice">Oxidized está desactivado: no se enviarán ejecuciones reales. Las políticas formadas solo por dispositivos DEMO pueden ejecutarse en modo simulado.</div>}
      {view === 'policies' && canViewPolicies && <>
        <div className="pilot-notice backup-notice">Las programaciones se guardan en SIGRED; la ejecución automática requiere un planificador aún no configurado. No asignes dispositivos DEMO a ejecuciones reales.</div>
        {visiblePolicies.length
          ? <div className="table-wrap backup-table-wrap">
            <table className="backup-policy-table">
              <thead><tr><th>Política</th><th>Dispositivos</th><th>Programación</th><th>Estado</th><th>Ejecuciones</th><th>Acciones</th></tr></thead>
              <tbody>{visiblePolicies.map((policy) => {
                const hasMixedDevices = policy.has_demo_devices && !policy.is_demo
                const canSimulate = canExecute && policy.is_demo && policy.assignment_count > 0
                const canRunReal = canExecute && oxidizedEnabled && !policy.has_demo_devices && policy.assignment_count > 0
                return <tr key={policy.id}>
                  <td className="backup-policy-name">
                    <strong>{policy.name}</strong>
                    <span>{policy.description || 'Sin descripción'}</span>
                    {policy.is_demo && <span className="status demo">DEMO</span>}
                    {hasMixedDevices && <span className="status warning">Contiene DEMO y equipos reales</span>}
                  </td>
                  <td>{policy.assignment_count}</td>
                  <td>{policy.schedules.length
                    ? policy.schedules.map((schedule) => <span className="schedule-label" key={schedule.id}>{backupFrequencyLabels[schedule.frequency] || schedule.frequency}{schedule.is_active ? '' : ' (inactiva)'}</span>)
                    : <span className="settings-hint">Sin programación</span>}</td>
                  <td><span className={`status ${policy.is_active ? 'success' : ''}`}>{policy.is_active ? 'Activa' : 'Inactiva'}</span></td>
                  <td>{policy.run_count}</td>
                  <td className="action-cell backup-actions">
                    {canChangePolicy && <button className="table-action-button edit" type="button" onClick={() => onEditPolicy(policy)} disabled={saving}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>}
                    {canChangePolicy && <button className={`table-action-button ${policy.is_active ? 'deactivate' : 'detail'}`} type="button" onClick={() => {
                      const action = policy.is_active ? 'desactivar' : 'activar'
                      if (window.confirm(`¿${action.charAt(0).toUpperCase()}${action.slice(1)} la política "${policy.name}"?`)) onSetPolicyActive(policy)
                    }} disabled={saving}><span>{policy.is_active ? 'Desactivar' : 'Activar'}</span></button>}
                    {canExecute && <button className="table-action-button detail" type="button" onClick={() => onRunPolicy(policy.id)} disabled={!policy.is_active || busyPolicy !== null || (!canRunReal && !canSimulate)} title={hasMixedDevices ? 'Separa los dispositivos DEMO de los reales antes de ejecutar.' : !policy.assignment_count ? 'Asigna al menos un dispositivo habilitado.' : !canRunReal && !canSimulate ? 'Oxidized no está disponible o faltan permisos.' : undefined}>
                      <History size={15} aria-hidden="true" /><span>{busyPolicy === policy.id ? 'Ejecutando...' : policy.is_demo ? 'Simular' : 'Ejecutar'}</span>
                    </button>}
                    {hasMixedDevices && <span className="backup-action-hint">No se puede ejecutar una política mixta.</span>}
                  </td>
                </tr>
              })}</tbody>
            </table>
          </div>
          : <div className="empty-state"><Shield size={28} /><h3>No hay políticas para mostrar</h3><p>{searchValue ? 'Prueba con otro término de búsqueda.' : 'Agrega una política y asígnale dispositivos para iniciar.'}</p></div>}
      </>}
      {view === 'runs' && canViewRuns && <>
        {visibleRuns.length
          ? <div className="table-wrap backup-table-wrap">
            <table className="backup-run-table">
              <thead><tr><th>Fecha</th><th>Política</th><th>Origen</th><th>Dispositivos</th><th>Resultado</th><th>Detalle</th></tr></thead>
              <tbody>{visibleRuns.map((run) => <tr key={run.id}>
                <td>{new Date(run.created_at).toLocaleString('es-PE')}</td>
                <td><strong>{run.policy_name}</strong>{run.is_demo && <span className="status demo run-demo-badge">DEMO</span>}</td>
                <td>{run.trigger_type === 'manual' && run.is_demo ? 'Simulada' : statusLabels[run.trigger_type] || run.trigger_type}</td>
                <td>{run.attempts.length}</td>
                <td><span className={`status ${run.status === 'success' ? 'success' : run.status === 'failed' ? 'danger' : ''}`}>{statusLabels[run.status] || run.status}</span></td>
                <td><button className="table-action-button detail" type="button" onClick={() => onViewRun(run)}><Eye size={15} aria-hidden="true" /><span>Ver intentos</span></button></td>
              </tr>)}</tbody>
            </table>
          </div>
          : <div className="empty-state"><History size={28} /><h3>No hay ejecuciones para mostrar</h3><p>{searchValue ? 'Prueba con otro término de búsqueda.' : 'Las ejecuciones aparecerán aquí al ejecutar o simular una política.'}</p></div>}
      </>}
      {['versions', 'comparisons', 'recovery'].includes(view) && <BackupDataPanel
        view={view}
        search={search}
        canViewVersions={canViewVersions}
        canViewRecoveryPlans={canViewRecoveryPlans}
        canAddRecoveryPlans={canAddRecoveryPlans}
        canApproveRecoveryPlans={canApproveRecoveryPlans}
        canExecuteRecoveryPlans={canExecuteRecoveryPlans}
      />}
    </section>
  )
}

function BackupDataPanel({ view, search, canViewVersions, canViewRecoveryPlans, canAddRecoveryPlans, canApproveRecoveryPlans, canExecuteRecoveryPlans }: {
  view: BackupView
  search: string
  canViewVersions: boolean
  canViewRecoveryPlans: boolean
  canAddRecoveryPlans: boolean
  canApproveRecoveryPlans: boolean
  canExecuteRecoveryPlans: boolean
}) {
  const [versions, setVersions] = useState<ConfigVersion[]>([])
  const [plans, setPlans] = useState<RecoveryPlan[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [plansLoading, setPlansLoading] = useState(false)
  const [error, setError] = useState('')
  const [deviceFilter, setDeviceFilter] = useState('')
  const [comparisonDeviceId, setComparisonDeviceId] = useState('')
  const [fromVersionId, setFromVersionId] = useState('')
  const [toVersionId, setToVersionId] = useState('')
  const [diffResult, setDiffResult] = useState<{ diff: string; is_demo: boolean; comparison: { device_name: string; change_summary: string } } | null>(null)
  const [selectedVersion, setSelectedVersion] = useState<ConfigVersion | null>(null)
  const [content, setContent] = useState('')
  const [contentLoading, setContentLoading] = useState(false)
  const [showPlanForm, setShowPlanForm] = useState(false)
  const [savingPlan, setSavingPlan] = useState(false)
  const [busyPlanId, setBusyPlanId] = useState<number | null>(null)

  useEffect(() => {
    const needsVersions = ['versions', 'comparisons'].includes(view)
      || (view === 'recovery' && canAddRecoveryPlans)
    if (!canViewVersions || !needsVersions) return
    let cancelled = false
    async function loadVersions() {
      setVersionsLoading(true)
      setError('')
      try {
        const result = await api<{ versions: ConfigVersion[] }>('/api/backups/versions/?limit=500')
        if (!cancelled) setVersions(result.versions)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar las versiones.')
      } finally {
        if (!cancelled) setVersionsLoading(false)
      }
    }
    void loadVersions()
    return () => { cancelled = true }
  }, [view, canViewVersions, canAddRecoveryPlans])

  useEffect(() => {
    if (view !== 'recovery' || !canViewRecoveryPlans) return
    let cancelled = false
    async function loadPlans() {
      setPlansLoading(true)
      setError('')
      try {
        const result = await api<{ plans: RecoveryPlan[] }>('/api/backups/recovery-plans/')
        if (!cancelled) setPlans(result.plans)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar los planes.')
      } finally {
        if (!cancelled) setPlansLoading(false)
      }
    }
    void loadPlans()
    return () => { cancelled = true }
  }, [view, canViewRecoveryPlans])

  const deviceOptions = [...new Map(versions.map((version) => [version.device_id, version.device_name])).entries()]
  const activeComparisonDevice = comparisonDeviceId || String(deviceOptions[0]?.[0] ?? '')
  const comparisonVersions = versions.filter((version) => String(version.device_id) === activeComparisonDevice)
  const visibleVersions = versions.filter((version) =>
    (!deviceFilter || String(version.device_id) === deviceFilter)
    && `${version.device_name} ${version.source} ${version.external_ref} ${version.notes}`
      .toLowerCase().includes(search.trim().toLowerCase()),
  )
  const visiblePlans = plans.filter((plan) =>
    `${plan.device_name} ${plan.reason} ${plan.status} ${plan.requested_by}`
      .toLowerCase().includes(search.trim().toLowerCase()),
  )

  async function showVersionContent(version: ConfigVersion) {
    setSelectedVersion(version)
    setContent('')
    setContentLoading(true)
    setError('')
    try {
      const result = await api<{ content: string }>(`/api/backups/versions/${version.id}/content/`)
      setContent(result.content)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el contenido.')
    } finally {
      setContentLoading(false)
    }
  }

  async function compareVersions() {
    setError('')
    setDiffResult(null)
    try {
      const result = await api<NonNullable<typeof diffResult>>('/api/backups/comparisons/', {
        method: 'POST',
        body: JSON.stringify({
          from_version_id: Number(fromVersionId),
          to_version_id: Number(toVersionId),
        }),
      })
      setDiffResult(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron comparar las versiones.')
    }
  }

  async function createPlan(values: { device_id: number; config_version_id: number; reason: string }) {
    setSavingPlan(true)
    setError('')
    try {
      const result = await api<{ plan: RecoveryPlan }>('/api/backups/recovery-plans/', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      setPlans((current) => [result.plan, ...current])
      setShowPlanForm(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo solicitar la recuperación.')
    } finally {
      setSavingPlan(false)
    }
  }

  async function transitionPlan(plan: RecoveryPlan, action: 'approve' | 'execute') {
    const actionLabel = action === 'approve' ? 'aprobar' : 'registrar la ejecución supervisada de'
    if (!window.confirm(`¿Deseas ${actionLabel} el plan #${plan.id} para "${plan.device_name}"?`)) return
    setBusyPlanId(plan.id)
    setError('')
    try {
      const result = await api<{ plan: RecoveryPlan }>(`/api/backups/recovery-plans/${plan.id}/${action}/`, { method: 'POST' })
      setPlans((current) => current.map((item) => item.id === plan.id ? result.plan : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el plan.')
    } finally {
      setBusyPlanId(null)
    }
  }

  return (
    <>
      {error && !selectedVersion && !showPlanForm && <div className="error-banner backup-notice" role="alert">{error}</div>}
      {view === 'recovery' && canAddRecoveryPlans && <div className="backup-subview-heading"><p>Solicita una recuperación a partir de una versión registrada.</p><button className="add-device-button" type="button" onClick={() => setShowPlanForm(true)}><Plus size={17} />Solicitar recuperación</button></div>}
      {view === 'versions' && <>
        <div className="filter-bar" aria-label="Filtros de versiones">
          <select aria-label="Filtrar versiones por dispositivo" value={deviceFilter} onChange={(event) => setDeviceFilter(event.target.value)}>
            <option value="">Todos los dispositivos</option>
            {deviceOptions.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
        </div>
        {versionsLoading ? <div className="loading">Cargando versiones...</div>
          : visibleVersions.length ? <div className="table-wrap backup-table-wrap"><table className="backup-version-table">
            <thead><tr><th>Dispositivo</th><th>Origen</th><th>Fecha</th><th>Tamaño</th><th>Referencia</th><th>Acción</th></tr></thead>
            <tbody>{visibleVersions.map((version) => <tr key={version.id}>
              <td><strong>{version.device_name}</strong>{version.is_demo && <span className="status demo run-demo-badge">DEMO</span>}</td>
              <td>{version.source === 'oxidized' ? 'Oxidized' : version.source === 'demo' ? 'Demostración' : 'Importación manual'}</td>
              <td>{new Date(version.collected_at).toLocaleString('es-PE')}</td>
              <td>{version.size_bytes === null ? '—' : `${version.size_bytes.toLocaleString('es-PE')} bytes`}</td>
              <td><code>{version.external_ref}</code></td>
              <td><button className="table-action-button detail" type="button" onClick={() => void showVersionContent(version)}><Eye size={15} aria-hidden="true" /><span>Ver contenido</span></button></td>
            </tr>)}</tbody>
          </table></div>
            : <div className="empty-state"><FileText size={28} /><h3>No hay versiones para mostrar</h3><p>{search.trim() || deviceFilter ? 'Cambia la búsqueda o el filtro de dispositivo.' : 'Las versiones registradas por SIGRED aparecerán aquí.'}</p></div>}
      </>}
      {view === 'comparisons' && <>
        {versionsLoading ? <div className="loading">Cargando versiones...</div>
          : comparisonVersions.length >= 2 ? <div className="comparison-controls">
            <label>Dispositivo
              <select value={activeComparisonDevice} onChange={(event) => { setComparisonDeviceId(event.target.value); setFromVersionId(''); setToVersionId(''); setDiffResult(null) }}>
                {deviceOptions.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>
            <label>Versión inicial
              <select value={fromVersionId} onChange={(event) => setFromVersionId(event.target.value)}>
                <option value="">Selecciona una versión</option>
                {comparisonVersions.map((version) => <option value={version.id} key={version.id}>#{version.id} · {new Date(version.collected_at).toLocaleString('es-PE')}{version.is_demo ? ' · DEMO' : ''}</option>)}
              </select>
            </label>
            <label>Versión final
              <select value={toVersionId} onChange={(event) => setToVersionId(event.target.value)}>
                <option value="">Selecciona una versión</option>
                {comparisonVersions.map((version) => <option value={version.id} key={version.id}>#{version.id} · {new Date(version.collected_at).toLocaleString('es-PE')}{version.is_demo ? ' · DEMO' : ''}</option>)}
              </select>
            </label>
            <button className="primary-button comparison-submit" type="button" disabled={!fromVersionId || !toVersionId || fromVersionId === toVersionId} onClick={() => void compareVersions()}><GitCompareArrows size={16} />Comparar</button>
          </div>
            : <div className="empty-state"><GitCompareArrows size={28} /><h3>Se necesitan dos versiones</h3><p>Registra al menos dos versiones del mismo dispositivo para compararlas.</p></div>}
        {diffResult && <section className="comparison-result">
          <div className="comparison-result-heading"><div><strong>{diffResult.comparison.device_name}</strong><p>{diffResult.comparison.change_summary}</p></div>{diffResult.is_demo && <span className="status demo">DEMO</span>}</div>
          <pre className="config-content diff-content" aria-label="Diferencias entre versiones">{diffResult.diff || 'Sin diferencias entre las versiones seleccionadas.'}</pre>
        </section>}
      </>}
      {view === 'recovery' && <>
        <div className="pilot-notice backup-notice">Las recuperaciones requieren supervisión autorizada. Registrar una ejecución no envía comandos ni modifica equipos.</div>
        {plansLoading ? <div className="loading">Cargando planes de recuperación...</div>
          : visiblePlans.length ? <div className="table-wrap backup-table-wrap"><table className="backup-recovery-table">
            <thead><tr><th>Dispositivo</th><th>Versión</th><th>Motivo</th><th>Estado</th><th>Solicitó / aprobó</th><th>Acciones</th></tr></thead>
            <tbody>{visiblePlans.map((plan) => <tr key={plan.id}>
              <td><strong>{plan.device_name}</strong>{plan.is_demo && <span className="status demo run-demo-badge">DEMO</span>}</td>
              <td>#{plan.config_version_id}</td>
              <td>{plan.reason}</td>
              <td><span className={`status ${plan.status === 'approved' || plan.status === 'executed' ? 'success' : plan.status === 'pending_approval' ? 'warning' : ''}`}>{statusLabels[plan.status] || plan.status}</span></td>
              <td>{plan.requested_by}{plan.approved_by && <span className="table-entity"><span>Aprobó: {plan.approved_by}</span></span>}</td>
              <td className="action-cell backup-actions">
                {canApproveRecoveryPlans && plan.status === 'pending_approval' && <button className="table-action-button detail" type="button" disabled={busyPlanId === plan.id} onClick={() => void transitionPlan(plan, 'approve')}><Check size={15} aria-hidden="true" /><span>Aprobar</span></button>}
                {canExecuteRecoveryPlans && plan.status === 'approved' && <button className="table-action-button edit" type="button" disabled={busyPlanId === plan.id} onClick={() => void transitionPlan(plan, 'execute')}><Check size={15} aria-hidden="true" /><span>Registrar ejecución</span></button>}
                {plan.status === 'executed' && plan.executed_at && <span>{new Date(plan.executed_at).toLocaleString('es-PE')}</span>}
              </td>
            </tr>)}</tbody>
          </table></div>
            : <div className="empty-state"><Shield size={28} /><h3>No hay planes de recuperación</h3><p>{search.trim() ? 'Prueba con otra búsqueda.' : 'Las solicitudes y aprobaciones aparecerán aquí.'}</p></div>}
      </>}
      {selectedVersion && <ConfigVersionViewer version={selectedVersion} content={content} loading={contentLoading} error={error} onClose={() => { setSelectedVersion(null); setError('') }} />}
      {showPlanForm && <RecoveryPlanForm versions={versions} saving={savingPlan} error={error} onCancel={() => { setShowPlanForm(false); setError('') }} onSubmit={createPlan} />}
    </>
  )
}

function ConfigVersionViewer({ version, content, loading, error, onClose }: {
  version: ConfigVersion
  content: string
  loading: boolean
  error: string
  onClose: () => void
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="device-modal config-version-modal" role="dialog" aria-modal="true" aria-labelledby="config-version-title">
        <div className="modal-heading"><div><p className="eyebrow">Versión #{version.id} · {new Date(version.collected_at).toLocaleString('es-PE')}</p><h2 id="config-version-title">{version.device_name}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar contenido">×</button></div>
        {version.is_demo && <div className="info-banner backup-notice">Contenido simulado DEMO; no representa la configuración de un equipo real.</div>}
        {error && <div className="error-banner" role="alert">{error}</div>}
        {loading ? <div className="loading">Cargando contenido...</div> : content && <pre className="config-content">{content}</pre>}
      </section>
    </div>
  )
}

function RecoveryPlanForm({ versions, saving, error, onCancel, onSubmit }: {
  versions: ConfigVersion[]
  saving: boolean
  error: string
  onCancel: () => void
  onSubmit: (values: { device_id: number; config_version_id: number; reason: string }) => Promise<void>
}) {
  const devices = [...new Map(versions.map((version) => [version.device_id, version.device_name])).entries()]
  const [deviceId, setDeviceId] = useState(String(devices[0]?.[0] ?? ''))
  const [versionId, setVersionId] = useState('')
  const [reason, setReason] = useState('')
  const availableVersions = versions.filter((version) => String(version.device_id) === deviceId)
  const selectedVersionId = availableVersions.some((version) => String(version.id) === versionId)
    ? versionId
    : String(availableVersions[0]?.id ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!deviceId || !selectedVersionId) return
    void onSubmit({
      device_id: Number(deviceId),
      config_version_id: Number(selectedVersionId),
      reason,
    })
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel() }}>
      <section className="device-modal recovery-plan-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-plan-title">
        <div className="modal-heading"><div><p className="eyebrow">Recuperación supervisada</p><h2 id="recovery-plan-title">Solicitar plan</h2></div><button className="icon-button" type="button" onClick={onCancel} disabled={saving} aria-label="Cerrar solicitud">×</button></div>
        {error && <div className="error-banner" role="alert">{error}</div>}
        {!versions.length
          ? <div className="empty-state"><FileText size={28} /><p>Se necesita al menos una versión registrada antes de solicitar una recuperación.</p></div>
          : <form className="device-form" onSubmit={submit}>
            <label className="wide-field">Dispositivo
              <select required value={deviceId} onChange={(event) => setDeviceId(event.target.value)}>{devices.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select>
            </label>
            <label className="wide-field">Versión de configuración
              <select required value={selectedVersionId} onChange={(event) => setVersionId(event.target.value)}>{availableVersions.map((version) => <option value={version.id} key={version.id}>#{version.id} · {new Date(version.collected_at).toLocaleString('es-PE')}{version.is_demo ? ' · DEMO' : ''}</option>)}</select>
            </label>
            <label className="wide-field">Motivo de la recuperación
              <textarea required minLength={5} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <p className="wide-field form-notice">La solicitud quedará pendiente de aprobación. Su registro no ejecuta una restauración real.</p>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || !selectedVersionId}>{saving ? 'Enviando...' : 'Solicitar aprobación'}</button></div>
          </form>}
      </section>
    </div>
  )
}

function localDateTimeValue(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function BackupPolicyForm({ policy, devices, saving, error, onCancel, onSubmit }: {
  policy?: Policy
  devices: BackupDeviceOption[]
  saving: boolean
  error: string
  onCancel: () => void
  onSubmit: (values: BackupPolicyFormValues, policyId?: number) => Promise<void>
}) {
  const [values, setValues] = useState<BackupPolicyFormValues>(() => ({
    name: policy?.name || '',
    description: policy?.description || '',
    is_active: policy?.is_active ?? true,
    default_retry_count: policy?.default_retry_count ?? 2,
    default_timeout_seconds: policy?.default_timeout_seconds ?? 120,
    device_ids: policy?.device_ids || [],
    schedules: (policy?.schedules.length ? policy.schedules : [{
      frequency: 'manual',
      cron_expression: '',
      timezone: 'America/Lima',
      next_run_at: null,
      is_active: true,
    }]).map((schedule) => ({
      ...schedule,
      next_run_at: localDateTimeValue(schedule.next_run_at),
    })),
  }))

  function toggleDevice(deviceId: number) {
    setValues((current) => ({
      ...current,
      device_ids: current.device_ids.includes(deviceId)
        ? current.device_ids.filter((id) => id !== deviceId)
        : [...current.device_ids, deviceId],
    }))
  }

  function updateSchedule(index: number, patch: Partial<BackupScheduleFormValue>) {
    setValues((current) => ({
      ...current,
      schedules: current.schedules.map((schedule, scheduleIndex) =>
        scheduleIndex === index ? { ...schedule, ...patch } : schedule,
      ),
    }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void onSubmit(values, policy?.id)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel() }}>
      <section className="device-modal backup-policy-modal" role="dialog" aria-modal="true" aria-labelledby="backup-policy-title">
        <div className="modal-heading">
          <div><p className="eyebrow">Respaldos / políticas</p><h2 id="backup-policy-title">{policy ? 'Editar política' : 'Agregar política'}</h2></div>
          <button className="icon-button" type="button" onClick={onCancel} disabled={saving} aria-label="Cerrar formulario">×</button>
        </div>
        <p className="form-notice">Las programaciones y reintentos quedan guardados, pero todavía no se ejecutan automáticamente. La simulación se limita a dispositivos DEMO.</p>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <form className="device-form backup-policy-form" onSubmit={submit}>
          <label className="wide-field">Nombre de la política
            <input required maxLength={150} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} />
          </label>
          <label className="wide-field">Descripción
            <textarea rows={2} value={values.description} onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))} />
          </label>
          <label>Reintentos configurados
            <input type="number" min="0" max="32767" value={values.default_retry_count} onChange={(event) => setValues((current) => ({ ...current, default_retry_count: Number(event.target.value) }))} />
          </label>
          <label>Timeout (segundos)
            <input type="number" min="1" value={values.default_timeout_seconds} onChange={(event) => setValues((current) => ({ ...current, default_timeout_seconds: Number(event.target.value) }))} />
          </label>
          <label className="demo-check wide-field"><input type="checkbox" checked={values.is_active} onChange={(event) => setValues((current) => ({ ...current, is_active: event.target.checked }))} />Política activa</label>

          <fieldset className="wide-field backup-device-picker">
            <legend>Dispositivos asignados</legend>
            {devices.length
              ? <div className="backup-device-list">{devices.map((device) => <label className="choice-item backup-device-choice" key={device.id}>
                <input type="checkbox" checked={values.device_ids.includes(device.id)} onChange={() => toggleDevice(device.id)} />
                <span><strong>{device.name}</strong>{device.hostname && <small>{device.hostname}</small>}</span>
                {device.is_demo && <span className="status demo">DEMO</span>}
                {device.status === 'retired' && <span className="status danger">Retirado</span>}
              </label>)}</div>
              : <p className="settings-hint">No hay dispositivos disponibles para asignar.</p>}
          </fieldset>

          <div className="wide-field backup-schedule-heading">
            <div><strong>Programaciones</strong><span>Se conservan en SIGRED; el planificador todavía no las ejecuta.</span></div>
            <button className="secondary-button" type="button" onClick={() => setValues((current) => ({
              ...current,
              schedules: [...current.schedules, {
                frequency: 'manual',
                cron_expression: '',
                timezone: 'America/Lima',
                next_run_at: '',
                is_active: true,
              }],
            }))}>Agregar programación</button>
          </div>
          {values.schedules.map((schedule, index) => <fieldset className="wide-field backup-schedule-card" key={schedule.id ?? `new-${index}`}>
            <legend>Programación {index + 1}</legend>
            <button className="backup-schedule-remove" type="button" onClick={() => setValues((current) => ({
              ...current,
              schedules: current.schedules.filter((_, scheduleIndex) => scheduleIndex !== index),
            }))} aria-label={`Quitar programación ${index + 1}`}>Quitar</button>
            <div className="backup-schedule-fields">
              <label>Frecuencia
                <select value={schedule.frequency} onChange={(event) => updateSchedule(index, {
                  frequency: event.target.value,
                  cron_expression: event.target.value === 'cron' ? schedule.cron_expression : '',
                  next_run_at: event.target.value === 'manual' ? '' : schedule.next_run_at,
                })}>
                  {Object.entries(backupFrequencyLabels).map(([frequency, label]) => <option value={frequency} key={frequency}>{label}</option>)}
                </select>
              </label>
              <label>Zona horaria
                <input required maxLength={50} value={schedule.timezone} onChange={(event) => updateSchedule(index, { timezone: event.target.value })} />
              </label>
              {schedule.frequency === 'cron' && <label className="wide-field">Expresión cron
                <input required maxLength={100} value={schedule.cron_expression} onChange={(event) => updateSchedule(index, { cron_expression: event.target.value })} placeholder="0 2 * * 1" />
              </label>}
              {schedule.frequency !== 'manual' && <label className="wide-field">Próxima ejecución (opcional)
                <input type="datetime-local" value={schedule.next_run_at} onChange={(event) => updateSchedule(index, { next_run_at: event.target.value })} />
              </label>}
              <label className="demo-check wide-field"><input type="checkbox" checked={schedule.is_active} onChange={(event) => updateSchedule(index, { is_active: event.target.checked })} />Programación activa</label>
            </div>
          </fieldset>)}
          <div className="form-actions">
            <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancelar</button>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar política'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function BackupRunDetails({ run, onClose }: { run: BackupRun; onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="device-modal backup-run-modal" role="dialog" aria-modal="true" aria-labelledby="backup-run-title">
        <div className="modal-heading">
          <div><p className="eyebrow">Ejecución #{run.id}</p><h2 id="backup-run-title">{run.policy_name}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar detalle">×</button>
        </div>
        <div className="backup-run-summary">
          <span className={`status ${run.status === 'success' ? 'success' : run.status === 'failed' ? 'danger' : ''}`}>{statusLabels[run.status] || run.status}</span>
          {run.is_demo && <span className="status demo">DEMO</span>}
          <span>{run.trigger_type === 'manual' && run.is_demo ? 'Simulada' : statusLabels[run.trigger_type] || run.trigger_type}</span>
          <span>{new Date(run.created_at).toLocaleString('es-PE')}</span>
        </div>
        {run.summary && <p className="backup-run-message">{run.summary}</p>}
        {run.attempts.length
          ? <div className="table-wrap backup-table-wrap">
            <table className="backup-attempt-table">
              <thead><tr><th>Dispositivo</th><th>Intento</th><th>Estado</th><th>Referencia Oxidized</th><th>Error</th></tr></thead>
              <tbody>{run.attempts.map((attempt) => <tr key={attempt.id}>
                <td><strong>{attempt.device_name}</strong>{attempt.is_demo && <span className="status demo run-demo-badge">DEMO</span>}</td>
                <td>{attempt.attempt_number}</td>
                <td><span className={`status ${attempt.status === 'success' ? 'success' : attempt.status === 'failed' ? 'danger' : ''}`}>{statusLabels[attempt.status] || attempt.status}</span></td>
                <td><code>{attempt.oxidized_version_ref || attempt.oxidized_node_ref || '—'}</code></td>
                <td>{attempt.error_message ? <><strong>{attempt.error_code}</strong><span className="backup-error-message">{attempt.error_message}</span></> : '—'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          : <div className="empty-state"><History size={28} /><p>Esta ejecución no tiene intentos registrados.</p></div>}
      </section>
    </div>
  )
}

function RecentRuns({ runs, canViewDevices, onViewFailedDevice, onShowAll }: {
  runs: BackupRun[]
  canViewDevices: boolean
  onViewFailedDevice: (deviceId: number) => void
  onShowAll: () => void
}) {
  return (
    <section className="panel recent-runs">
      <div className="panel-heading">
        <div><p className="eyebrow">Respaldos</p><h2>Ejecuciones recientes</h2></div>
        <button type="button" onClick={onShowAll}>Ver historial <ChevronRight size={16} /></button>
      </div>
      {runs.length
        ? <div className="run-list">{runs.map((run) => (
          <article className="run-row" key={run.id}>
            <div>
              <strong>{run.policy_name}</strong>
              <span>{statusLabels[run.trigger_type] || run.trigger_type} · {new Date(run.created_at).toLocaleString('es-PE')}</span>
              <small>{run.summary || 'Sin resumen disponible'}</small>
              {run.attempts.filter((attempt) => attempt.status === 'failed').map((attempt) => (
                <div className="failed-device" key={attempt.id}>
                  <small>{attempt.device_name}: {statusLabels[attempt.status]}{attempt.error_message ? ` — ${attempt.error_message}` : ''}</small>
                  {canViewDevices && <button type="button" onClick={() => onViewFailedDevice(attempt.device_id)}>Ver dispositivo</button>}
                </div>
              ))}
            </div>
            <span className={`status ${run.status === 'success' ? 'success' : run.status === 'failed' ? 'danger' : ''}`}>{statusLabels[run.status] || run.status}</span>
          </article>
        ))}</div>
        : <div className="empty-state"><History size={28} /><p>Aún no hay ejecuciones registradas.</p></div>}
    </section>
  )
}

function ConfigurationPanel({ user, search }: { user: User; search: string }) {
  const [environment, setEnvironment] = useState('')
  const [oxidized, setOxidized] = useState<{ enabled: boolean; base_url: string; timeout_seconds: number } | null>(null)
  const [backupSettings, setBackupSettings] = useState<BackupSettings | null>(null)
  const [settingsForm, setSettingsForm] = useState<BackupSettingsFormValues | null>(null)
  const [profiles, setProfiles] = useState<CredentialProfile[]>([])
  const [profileForm, setProfileForm] = useState<CredentialProfile | 'new' | null>(null)
  const [profileStatus, setProfileStatus] = useState('true')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testingOxidized, setTestingOxidized] = useState(false)
  const [testingEmail, setTestingEmail] = useState(false)
  const [emailTestResult, setEmailTestResult] = useState<{ sent: boolean; message: string } | null>(null)
  const [connectionResult, setConnectionResult] = useState<{ connected: boolean; message: string } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      const requests: Promise<void>[] = [
        api<{ environment: string }>('/api/configuration/overview/')
          .then((result) => { if (!cancelled) setEnvironment(result.environment) })
          .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo consultar el entorno.') }),
      ]
      if (user.can_view_backups) {
        requests.push(
          api<typeof oxidized>('/api/configuration/oxidized/')
            .then((result) => { if (!cancelled && result) setOxidized(result) })
            .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo consultar Oxidized.') }),
        )
      }
      if (user.can_view_backup_settings) {
        requests.push(
          api<BackupSettings>('/api/configuration/backup-settings/')
            .then((result) => {
              if (!cancelled) {
                setBackupSettings(result)
                setSettingsForm({
                  retention_max_versions: result.retention_max_versions,
                  retention_days: result.retention_days,
                  max_retries: result.max_retries,
                  failure_notification_email: result.failure_notification_email,
                })
              }
            })
            .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar la configuración de respaldos.') }),
        )
      }
      if (user.can_view_credential_profiles) {
        requests.push(
          api<{ profiles: CredentialProfile[] }>('/api/configuration/credentials/')
            .then((result) => { if (!cancelled) setProfiles(result.profiles) })
            .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar los perfiles de credenciales.') }),
        )
      }
      await Promise.all(requests)
      if (!cancelled) setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [
    user.can_view_backups,
    user.can_view_backup_settings,
    user.can_view_credential_profiles,
  ])

  async function testOxidized() {
    setTestingOxidized(true)
    setConnectionResult(null)
    try {
      const result = await api<{ connected: boolean; node_count: number }>('/api/configuration/oxidized/test/', {
        method: 'POST',
      })
      setConnectionResult({
        connected: result.connected,
        message: `Conexión correcta. Nodos disponibles: ${result.node_count}.`,
      })
    } catch (err) {
      setConnectionResult({
        connected: false,
        message: err instanceof Error ? err.message : 'No se pudo conectar con Oxidized.',
      })
    } finally {
      setTestingOxidized(false)
    }
  }

  async function testBackupEmail() {
    setTestingEmail(true)
    setEmailTestResult(null)
    try {
      const result = await api<{ sent: boolean; detail: string }>(
        '/api/configuration/backup-settings/test-email/',
        { method: 'POST' },
      )
      setEmailTestResult({ sent: result.sent, message: result.detail })
    } catch (err) {
      setEmailTestResult({
        sent: false,
        message: err instanceof Error ? err.message : 'No se pudo enviar el correo de prueba.',
      })
    } finally {
      setTestingEmail(false)
    }
  }

  async function saveProfile(values: Partial<CredentialProfileValues>, profileId?: number) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await api<CredentialProfile>(
        `/api/configuration/credentials/${profileId ? `${profileId}/` : ''}`,
        {
          method: profileId ? 'PATCH' : 'POST',
          body: JSON.stringify(values),
        },
      )
      setProfiles((current) => profileId
        ? current.map((profile) => profile.id === profileId ? result : profile)
        : [...current, result].sort((a, b) => a.name.localeCompare(b.name)))
      setProfileForm(null)
      setNotice('Perfil de credenciales guardado.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el perfil de credenciales.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivateProfile(profile: CredentialProfile) {
    if (!profile.is_active) return
    if (!window.confirm(`¿Desactivar "${profile.name}"? La referencia y sus datos asociados se conservarán.`)) return
    await saveProfile({ is_active: false }, profile.id)
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault()
    if (!settingsForm || !backupSettings) return
    const retentionChanged = settingsForm.retention_max_versions !== backupSettings.retention_max_versions
      || settingsForm.retention_days !== backupSettings.retention_days
    if (retentionChanged && !window.confirm(
      'Aplicar estos límites puede eliminar referencias antiguas de versiones en SIGRED. No se borrará el historial almacenado en Oxidized. ¿Continuar?',
    )) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await api<BackupSettings>('/api/configuration/backup-settings/', {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      })
      setBackupSettings(result)
      setSettingsForm({
        retention_max_versions: result.retention_max_versions,
        retention_days: result.retention_days,
        max_retries: result.max_retries,
        failure_notification_email: result.failure_notification_email,
      })
      setNotice('Parámetros generales guardados.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.')
    } finally {
      setSaving(false)
    }
  }

  const filteredProfiles = profiles.filter((profile) =>
    `${profile.name} ${profile.purpose} ${profile.auth_type} ${profile.storage_reference} ${profile.notes}`
      .toLowerCase()
      .includes(search.toLowerCase())
    && (!profileStatus || String(profile.is_active) === profileStatus),
  )

  return (
    <section className="configuration-page">
      <div className="page-heading">
        <div><p className="eyebrow">Administración del sistema</p><h1>Configuración</h1></div>
        <span className={`environment ${environment === 'PRODUCTION' ? 'production' : ''}`}>{environment || 'Entorno'}</span>
      </div>
      {error && !profileForm && <div className="error-banner">{error}</div>}
      {notice && <div className="success-banner">{notice}</div>}
      {loading
        ? <div className="loading">Cargando configuración...</div>
        : <div className="configuration-grid">
          {user.can_view_backups && <section className="panel settings-card">
            <div className="panel-heading"><div><p className="eyebrow">Integración</p><h2>Oxidized</h2></div></div>
            {oxidized
              ? <div className="settings-card-content">
                <dl className="configuration-details">
                  <div><dt>Estado</dt><dd><span className={`status ${oxidized.enabled ? 'success' : ''}`}>{oxidized.enabled ? 'Activada' : 'Desactivada'}</span></dd></div>
                  <div><dt>URL configurada</dt><dd><code>{oxidized.base_url}</code></dd></div>
                  <div><dt>Timeout</dt><dd>{oxidized.timeout_seconds} segundos</dd></div>
                </dl>
                <button className="primary-button settings-primary-button" type="button" onClick={() => void testOxidized()} disabled={testingOxidized || !user.can_execute_backups} title={!user.can_execute_backups ? 'Necesitas permiso para ejecutar respaldos.' : undefined}>
                  {testingOxidized ? 'Probando...' : 'Probar conexión con Oxidized'}
                </button>
                {!user.can_execute_backups && <p className="settings-hint">No tienes permiso para probar la conexión.</p>}
                {connectionResult && <p className={connectionResult.connected ? 'settings-result success-text' : 'settings-result error-text'} role="status">{connectionResult.message}</p>}
              </div>
              : <div className="settings-card-content"><p className="settings-hint">No se pudo cargar el estado de Oxidized.</p></div>}
          </section>}

          {user.can_view_backup_settings && backupSettings && settingsForm && <section className="panel settings-card">
            <div className="panel-heading"><div><p className="eyebrow">Respaldos</p><h2>Parámetros generales</h2></div></div>
            <form className="device-form settings-form" onSubmit={(event) => void saveSettings(event)}>
              <label>Máximo de versiones por dispositivo
                <input type="number" min="1" value={settingsForm.retention_max_versions} disabled={!user.can_change_backup_settings} onChange={(event) => setSettingsForm((current) => current && ({ ...current, retention_max_versions: Number(event.target.value) }))} />
              </label>
              <label>Días máximos de retención
                <input type="number" min="1" value={settingsForm.retention_days} disabled={!user.can_change_backup_settings} onChange={(event) => setSettingsForm((current) => current && ({ ...current, retention_days: Number(event.target.value) }))} />
              </label>
              <p className="wide-field settings-hint">Se aplican ambos límites a las referencias de SIGRED. No se elimina el historial técnico almacenado en Oxidized.</p>
              <label>Máximo de reintentos
                <input type="number" min="0" max="32767" value={settingsForm.max_retries} disabled={!user.can_change_backup_settings} onChange={(event) => setSettingsForm((current) => current && ({ ...current, max_retries: Number(event.target.value) }))} />
              </label>
              <label>Correo para alertas de fallos
                <input type="email" maxLength={254} value={settingsForm.failure_notification_email} disabled={!user.can_change_backup_settings} onChange={(event) => {
                  setSettingsForm((current) => current && ({ ...current, failure_notification_email: event.target.value }))
                  setEmailTestResult(null)
                }} />
              </label>
              <p className="wide-field settings-hint">Las alertas se envían cuando una ejecución registra dispositivos fallidos. Configura SMTP en el entorno del backend; el botón prueba el destinatario guardado.</p>
              {user.can_change_backup_settings && <div className="wide-field">
                <button
                  className="secondary-button settings-email-test"
                  type="button"
                  onClick={() => void testBackupEmail()}
                  disabled={
                    testingEmail
                    || saving
                    || !backupSettings.failure_notification_email
                    || settingsForm.failure_notification_email !== backupSettings.failure_notification_email
                  }
                  title={
                    settingsForm.failure_notification_email !== backupSettings.failure_notification_email
                      ? 'Guarda el nuevo destinatario antes de probarlo.'
                      : undefined
                  }
                >
                  <Mail size={16} />{testingEmail ? 'Enviando...' : 'Enviar correo de prueba'}
                </button>
                {emailTestResult && <p className={`settings-result ${emailTestResult.sent ? 'success-text' : 'error-text'}`} role="status">{emailTestResult.message}</p>}
              </div>}
              {user.can_change_backup_settings && <div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar parámetros'}</button></div>}
            </form>
          </section>}

          {user.can_view_credential_profiles && <section className="panel settings-card settings-card-wide">
            <div className="panel-heading">
              <div><p className="eyebrow">Seguridad</p><h2>Perfiles de credenciales</h2></div>
              {user.can_add_credential_profiles && <button className="add-device-button" type="button" onClick={() => { setError(''); setProfileForm('new') }}><Plus size={17} />Agregar perfil</button>}
            </div>
            <p className="settings-hint settings-card-content">Se administra únicamente la referencia al almacén seguro. No ingreses contraseñas, llaves privadas ni tokens en SIGRED.</p>
            <div className="filter-bar">
              <select aria-label="Filtrar perfiles por estado" value={profileStatus} onChange={(event) => setProfileStatus(event.target.value)}>
                <option value="true">Activos</option><option value="false">Inactivos</option><option value="">Todos los estados</option>
              </select>
            </div>
            {filteredProfiles.length
              ? <div className="table-wrap">
                <table>
                  <thead><tr><th>Nombre</th><th>Uso</th><th>Tipo</th><th>Referencia segura</th><th>Estado</th>{user.can_change_credential_profiles && <th>Acciones</th>}</tr></thead>
                  <tbody>{filteredProfiles.map((profile) => <tr key={profile.id}>
                    <td><strong className="catalog-name">{profile.name}</strong></td>
                    <td>{credentialPurposeLabels[profile.purpose] || profile.purpose}</td>
                    <td>{credentialAuthTypeLabels[profile.auth_type] || profile.auth_type}</td>
                    <td><code>{profile.storage_reference}</code></td>
                    <td><span className={`status ${profile.is_active ? 'success' : ''}`}>{profile.is_active ? 'Activo' : 'Inactivo'}</span></td>
                    {user.can_change_credential_profiles && <td className="action-cell">
                      <button className="table-action-button edit" type="button" onClick={() => { setError(''); setProfileForm(profile) }}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>
                      {profile.is_active && <button className="table-action-button deactivate" type="button" onClick={() => void deactivateProfile(profile)} disabled={saving}><Ban size={15} aria-hidden="true" /><span>Desactivar</span></button>}
                    </td>}
                  </tr>)}</tbody>
                </table>
              </div>
              : <div className="empty-state"><Shield size={28} /><h3>No hay perfiles para mostrar</h3><p>Agrega un perfil o cambia la búsqueda o el filtro de estado.</p></div>}
          </section>}

        </div>}
      {profileForm && <CredentialProfileForm
        key={profileForm === 'new' ? 'new' : profileForm.id}
        record={profileForm === 'new' ? undefined : profileForm}
        saving={saving}
        error={error}
        onCancel={() => setProfileForm(null)}
        onSubmit={saveProfile}
      />}
    </section>
  )
}

function ProfilePasswordModal({ user, onClose }: { user: User; onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [visiblePasswords, setVisiblePasswords] = useState({
    current: false,
    new: false,
    confirmation: false,
  })

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (newPassword !== confirmPassword) {
      setError('La nueva contraseña y su confirmación no coinciden.')
      return
    }
    setSaving(true)
    try {
      await api('/api/auth/change-password/', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Contraseña actualizada correctamente.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className="device-modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <div className="modal-heading">
          <div><p className="eyebrow">Cuenta personal</p><h2 id="profile-modal-title">Mi perfil</h2></div>
          <button className="icon-button" type="button" onClick={onClose} disabled={saving} aria-label="Cerrar perfil">×</button>
        </div>
        <div className="profile-summary">
          <div className="avatar">{(user.first_name || user.username).charAt(0).toUpperCase()}</div>
          <div><strong>{user.first_name || user.username}</strong><span>{user.username} · {user.is_superuser ? 'Administrador' : 'Usuario'}</span></div>
        </div>
        <section className="profile-password-section">
          <h3>Cambiar contraseña</h3>
          {error && <div className="error-banner" role="alert">{error}</div>}
          {notice && <div className="success-banner" role="status">{notice}</div>}
          <form className="device-form profile-password-form" onSubmit={(event) => void changePassword(event)}>
            <PasswordField
              id="profile-current-password"
              label="Contraseña actual"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
              required
              wide
              visible={visiblePasswords.current}
              onToggle={() => setVisiblePasswords((current) => ({ ...current, current: !current.current }))}
            />
            <PasswordField
              id="profile-new-password"
              label="Nueva contraseña"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
              required
              visible={visiblePasswords.new}
              onToggle={() => setVisiblePasswords((current) => ({ ...current, new: !current.new }))}
            />
            <PasswordField
              id="profile-confirm-password"
              label="Confirmar nueva contraseña"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              required
              visible={visiblePasswords.confirmation}
              onToggle={() => setVisiblePasswords((current) => ({ ...current, confirmation: !current.confirmation }))}
            />
            <div className="form-actions">
              <button className="secondary-button" type="button" onClick={onClose} disabled={saving}>Cerrar</button>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Actualizando...' : 'Actualizar contraseña'}</button>
            </div>
          </form>
        </section>
      </section>
    </div>
  )
}

function CredentialProfileForm({ record, saving, error, onCancel, onSubmit }: {
  record?: CredentialProfile
  saving: boolean
  error: string
  onCancel: () => void
  onSubmit: (values: CredentialProfileValues, profileId?: number) => Promise<void>
}) {
  const [values, setValues] = useState<CredentialProfileValues>(() => ({
    name: record?.name || '',
    purpose: record?.purpose || 'backup',
    auth_type: record?.auth_type || 'ssh_password',
    storage_reference: record?.storage_reference || '',
    is_active: record?.is_active ?? true,
    notes: record?.notes || '',
  }))

  function submit(event: FormEvent) {
    event.preventDefault()
    void onSubmit(values, record?.id)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel() }}>
      <section className="device-modal credential-profile-modal" role="dialog" aria-modal="true" aria-labelledby="credential-profile-title">
        <div className="modal-heading">
          <div><p className="eyebrow">Seguridad / referencias seguras</p><h2 id="credential-profile-title">{record ? 'Editar perfil' : 'Agregar perfil'}</h2></div>
          <button className="icon-button" type="button" onClick={onCancel} disabled={saving} aria-label="Cerrar formulario">×</button>
        </div>
        <p className="form-notice">No ingreses secretos. Este perfil solo conserva una referencia a un almacén seguro externo.</p>
        {error && <div className="error-banner">{error}</div>}
        <form className="device-form settings-form" onSubmit={submit}>
          <label>Nombre
            <input required maxLength={120} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} />
          </label>
          <label>Uso
            <select value={values.purpose} onChange={(event) => setValues((current) => ({ ...current, purpose: event.target.value }))}>
              <option value="backup">Respaldos</option>
              <option value="monitoring">Monitoreo</option>
              <option value="admin">Administración</option>
              <option value="api">API</option>
            </select>
          </label>
          <label>Tipo de autenticación
            <select value={values.auth_type} onChange={(event) => setValues((current) => ({ ...current, auth_type: event.target.value }))}>
              <option value="ssh_password">SSH con contraseña (referencia)</option>
              <option value="ssh_key">SSH con llave (referencia)</option>
              <option value="snmp_v2">SNMP v2 (referencia)</option>
              <option value="snmp_v3">SNMP v3 (referencia)</option>
              <option value="api_token">Token API (referencia)</option>
              <option value="other">Otro</option>
            </select>
          </label>
          <label className="wide-field">Referencia en el almacén seguro
            <input required maxLength={255} value={values.storage_reference} onChange={(event) => setValues((current) => ({ ...current, storage_reference: event.target.value }))} placeholder="vault://ruta/al/secreto" />
          </label>
          <label className="wide-field">Notas
            <textarea rows={3} value={values.notes} onChange={(event) => setValues((current) => ({ ...current, notes: event.target.value }))} />
          </label>
          <label className="demo-check"><input type="checkbox" checked={values.is_active} onChange={(event) => setValues((current) => ({ ...current, is_active: event.target.checked }))} />Perfil activo</label>
          <div className="form-actions">
            <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancelar</button>
            <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar perfil'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function DeviceDetails({ device, runs, canViewRuns, canEdit, onClose, onEdit }: {
  device: InventoryDevice
  runs: BackupRun[]
  canViewRuns: boolean
  canEdit: boolean
  onClose: () => void
  onEdit: (device: InventoryDevice) => void
}) {
  const attempts = runs.flatMap((run) =>
    run.attempts
      .filter((attempt) => attempt.device_id === device.id)
      .map((attempt) => ({ ...attempt, run })),
  )

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="device-modal details-modal" role="dialog" aria-modal="true" aria-labelledby="device-details-title">
        <div className="modal-heading">
          <div><p className="eyebrow">Inventario / detalle del dispositivo</p><h2 id="device-details-title">{device.name}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar detalle">×</button>
        </div>
        {device.is_demo && <p className="demo-notice"><span className="status demo">DEMO</span> Registro de demostración; no representa un equipo real.</p>}
        <dl className="device-details-grid">
          <div><dt>Hostname</dt><dd>{device.hostname || 'Sin hostname'}</dd></div>
          <div><dt>IP de administración</dt><dd>{device.management_ip || 'Sin asignar'}</dd></div>
          <div><dt>Unidad</dt><dd>{device.unit__name}</dd></div>
          <div><dt>Ubicación</dt><dd>{device.location__name || 'Sin ubicación'}</dd></div>
          <div><dt>Fabricante / modelo</dt><dd>{[device.vendor__name, device.model__name].filter(Boolean).join(' / ') || 'Sin registrar'}</dd></div>
          <div><dt>Tipo de dispositivo</dt><dd>{deviceTypeLabels[device.device_type] || device.device_type}</dd></div>
          <div><dt>Estado / criticidad</dt><dd>{statusLabels[device.status] || device.status} · {criticalityLabels[device.criticality] || device.criticality}</dd></div>
          <div><dt>Número de serie</dt><dd>{device.serial_number || 'Sin registrar'}</dd></div>
          <div><dt>Código patrimonial</dt><dd>{device.asset_code || 'Sin registrar'}</dd></div>
          {device.description && <div className="details-wide"><dt>Descripción</dt><dd>{device.description}</dd></div>}
        </dl>
        <section className="details-section">
          <h3>Historial de respaldos</h3>
          {!canViewRuns
            ? <p className="unavailable-note">Tu rol no tiene permiso para consultar las ejecuciones de respaldo.</p>
            : attempts.length
              ? <div className="details-attempts">{attempts.map(({ run, ...attempt }) => (
                <article className="details-attempt" key={attempt.id}>
                  <div><strong>{run.policy_name}</strong><span>{new Date(run.created_at).toLocaleString('es-PE')}</span></div>
                  <span className={`status ${attempt.status === 'success' ? 'success' : attempt.status === 'failed' ? 'danger' : ''}`}>{statusLabels[attempt.status] || attempt.status}</span>
                  {attempt.error_message && <p>{attempt.error_message}</p>}
                </article>
              ))}</div>
              : <p className="unavailable-note">No hay intentos de respaldo para este dispositivo en las últimas 20 ejecuciones visibles.</p>}
        </section>
        <section className="details-section">
          <h3>Versiones y comparaciones</h3>
          <p className="unavailable-note">La API actual no expone versiones de configuración ni comparaciones. No se muestran datos simulados.</p>
        </section>
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Cerrar</button>
          {canEdit && <button type="button" className="primary-button" onClick={() => onEdit(device)}>Editar dispositivo</button>}
        </div>
      </section>
    </div>
  )
}

type CatalogRow = {
  id: number
  name: string
  type: string
  parent: string
  details: string
  isActive: boolean
  record: CatalogRecord
}

const tablePageSize = 10

function TablePagination({ page, pageCount, total, onChange }: {
  page: number
  pageCount: number
  total: number
  onChange: (page: number) => void
}) {
  if (pageCount <= 1) return null
  const firstItem = (page - 1) * tablePageSize + 1
  const lastItem = Math.min(page * tablePageSize, total)
  return (
    <nav className="table-pagination" aria-label="Paginación de resultados">
      <span>Mostrando {firstItem}–{lastItem} de {total}</span>
      <div>
        <button type="button" onClick={() => onChange(page - 1)} disabled={page === 1}>Anterior</button>
        <span>Página {page} de {pageCount}</span>
        <button type="button" onClick={() => onChange(page + 1)} disabled={page === pageCount}>Siguiente</button>
      </div>
    </nav>
  )
}

function CatalogTable({ kind, records, options, search, canEdit, saving, onEdit, onDeactivate }: {
  kind: CatalogKind
  records: CatalogRecord[]
  options: DeviceOptions
  search: string
  canEdit: boolean
  saving: boolean
  onEdit: (record: CatalogRecord) => void
  onDeactivate: (record: CatalogRecord) => void
}) {
  const [activeFilter, setActiveFilter] = useState('true')
  const [typeFilter, setTypeFilter] = useState('')
  const [relationFilter, setRelationFilter] = useState('')
  const [page, setPage] = useState(1)
  const choiceLabel = (choices: Choice[], value: string | null | undefined) =>
    choices.find((choice) => choice.value === value)?.label || value || 'Sin clasificar'
  const rows: CatalogRow[] = records.map((record) => {
    if (kind === 'units') {
      return {
        id: record.id,
        name: record.name,
        type: choiceLabel(options.unit_types, record.unit_type),
        parent: options.units.find((unit) => unit.id === record.parent)?.name || 'Sin unidad superior',
        details: record.code || 'Sin código',
        isActive: record.is_active,
        record,
      }
    }
    if (kind === 'locations') {
      return {
        id: record.id,
        name: record.name,
        type: choiceLabel(options.location_types, record.location_type),
        parent: options.units.find((unit) => unit.id === record.unit)?.name || `Unidad #${record.unit}`,
        details: options.locations.find((location) => location.id === record.parent)?.name || record.description || 'Sin detalle',
        isActive: record.is_active,
        record,
      }
    }
    if (kind === 'vendors') {
      return {
        id: record.id,
        name: record.name,
        type: 'Fabricante',
        parent: `${options.models.filter((model) => model.vendor_id === record.id).length} modelos activos`,
        details: record.website || 'Sin sitio web',
        isActive: record.is_active,
        record,
      }
    }
    return {
      id: record.id,
      name: record.name,
      type: choiceLabel(options.device_types, record.device_type),
      parent: options.vendors.find((vendor) => vendor.id === record.vendor)?.name || `Fabricante #${record.vendor}`,
      details: record.device_family || 'Sin familia',
      isActive: record.is_active,
      record,
    }
  })
  const filteredRows = rows.filter((row) =>
    `${row.name} ${row.type} ${row.parent} ${row.details} ${row.isActive ? 'activo' : 'inactivo'}`
      .toLowerCase()
      .includes(search.toLowerCase())
    && (!activeFilter || String(row.isActive) === activeFilter)
    && (!typeFilter || row.type === typeFilter)
    && (!relationFilter || row.parent === relationFilter),
  )
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / tablePageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filteredRows.slice((currentPage - 1) * tablePageSize, currentPage * tablePageSize)
  const types = [...new Set(rows.map((row) => row.type))].sort((a, b) => a.localeCompare(b))
  const relations = [...new Set(rows.map((row) => row.parent))].sort((a, b) => a.localeCompare(b))

  return (
    <>
      <div className="filter-bar" aria-label="Filtros de catálogo">
        <select aria-label="Filtrar por estado" value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}>
          <option value="true">Activos</option><option value="false">Inactivos</option><option value="">Todos los estados</option>
        </select>
        <select aria-label="Filtrar por tipo" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
          <option value="">Todos los tipos</option>{types.map((type) => <option value={type} key={type}>{type}</option>)}
        </select>
        <select aria-label={kind === 'locations' ? 'Filtrar por unidad institucional' : kind === 'models' ? 'Filtrar por fabricante' : 'Filtrar por relación'} value={relationFilter} onChange={(event) => setRelationFilter(event.target.value)}>
          <option value="">Todas las relaciones</option>{relations.map((relation) => <option value={relation} key={relation}>{relation}</option>)}
        </select>
      </div>
      {filteredRows.length
        ? <div className="table-wrap catalog-table">
          <table>
            <thead><tr><th>Nombre</th><th>Tipo</th><th>Relación</th><th>Información</th><th>Estado</th>{canEdit && <th>Acciones</th>}</tr></thead>
            <tbody>{pageRows.map((row) => <tr key={row.id}>
              <td><strong className="catalog-name">{row.name}</strong></td>
              <td>{row.type}</td>
              <td>{row.parent}</td>
              <td>{row.details}</td>
              <td><span className={`status ${row.isActive ? 'success' : ''}`}>{row.isActive ? 'Activo' : 'Inactivo'}</span></td>
              {canEdit && <td className="action-cell">
                <button className="table-action-button edit" type="button" onClick={() => onEdit(row.record)}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>
                {row.isActive && <button className="table-action-button deactivate" type="button" onClick={() => onDeactivate(row.record)} disabled={saving}><Ban size={15} aria-hidden="true" /><span>Desactivar</span></button>}
              </td>}
            </tr>)}</tbody>
          </table>
        </div>
        : <div className="empty-state"><Boxes size={30} /><h3>No hay registros para mostrar</h3><p>Agrega un registro o cambia la búsqueda o los filtros.</p></div>}
      <TablePagination page={currentPage} pageCount={pageCount} total={filteredRows.length} onChange={setPage} />
    </>
  )
}

function CatalogForm({ kind, record, options, saving, onCancel, onSubmit }: {
  kind: CatalogKind
  record?: CatalogRecord
  options: DeviceOptions
  saving: boolean
  onCancel: () => void
  onSubmit: (values: CatalogPayload, objectId?: number) => Promise<void>
}) {
  const initialValues: Record<string, string> = {
    name: record?.name || '',
    code: record?.code || '',
    unit_type: record?.unit_type || 'other',
    unit: record?.unit ? String(record.unit) : '',
    parent: record?.parent ? String(record.parent) : '',
    location_type: record?.location_type || 'building',
    description: record?.description || '',
    website: record?.website || '',
    vendor: record?.vendor ? String(record.vendor) : '',
    device_family: record?.device_family || '',
    device_type: record?.device_type || 'other',
    notes: record?.notes || '',
  }
  const initialIsActive = record?.is_active ?? true
  const [values, setValues] = useState<Record<string, string>>(initialValues)
  const [isActive, setIsActive] = useState(initialIsActive)
  const locationTypeChoices = options.location_types.filter(
    (choice) => choice.value !== 'campus' || record?.location_type === 'campus',
  )
  const title: Record<CatalogKind, string> = {
    units: 'unidad institucional',
    locations: 'ubicación',
    vendors: 'fabricante',
    models: 'modelo',
  }

  function update(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const fields: Record<CatalogKind, string[]> = {
      units: ['name', 'code', 'unit_type', 'parent'],
      locations: ['unit', 'name', 'location_type', 'parent', 'description'],
      vendors: ['name', 'website'],
      models: ['vendor', 'name', 'device_family', 'device_type', 'notes'],
    }
    const payload: CatalogPayload = {}
    if (!record || isActive !== initialIsActive) payload.is_active = isActive
    for (const field of fields[kind]) {
      const value = values[field] || ''
      if (record && value === initialValues[field]) continue
      if (['unit', 'vendor', 'parent'].includes(field)) {
        payload[field] = value ? Number(value) : null
      } else {
        payload[field] = value
      }
    }
    void onSubmit(payload, record?.id)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal catalog-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-form-title">
        <div className="modal-heading"><div><p className="eyebrow">Administrar inventario</p><h2 id="catalog-form-title">{record ? 'Editar' : 'Registrar'} {title[kind]}</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        <form className="device-form" onSubmit={submit}>
          {kind === 'units' && <>
            <label>Nombre *<input required maxLength={150} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Código institucional<input maxLength={50} value={values.code || ''} onChange={(event) => update('code', event.target.value)} /></label>
            <label>Tipo de unidad<select value={values.unit_type || 'other'} onChange={(event) => update('unit_type', event.target.value)}>{options.unit_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
            <label>Unidad superior<select value={values.parent || ''} onChange={(event) => update('parent', event.target.value)}><option value="">Sin unidad superior</option>{options.units.filter((unit) => unit.id !== record?.id).map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>
          </>}
          {kind === 'locations' && <>
            <label>Unidad institucional *<select required value={values.unit || ''} onChange={(event) => setValues((current) => ({ ...current, unit: event.target.value, parent: '' }))}><option value="">Selecciona una unidad institucional</option>{record?.unit && !options.units.some((unit) => unit.id === record.unit) && <option value={record.unit}>Unidad #{record.unit} (inactiva; se conserva)</option>}{options.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>
            <label>Nombre *<input required maxLength={150} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Tipo de ubicación<select value={values.location_type || 'building'} onChange={(event) => update('location_type', event.target.value)}>{locationTypeChoices.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
            <label>Ubicación superior<select value={values.parent || ''} onChange={(event) => update('parent', event.target.value)}><option value="">Sin ubicación superior</option>{record?.parent && !options.locations.some((location) => location.id === record.parent) && <option value={record.parent}>Ubicación #{record.parent} (inactiva; se conserva)</option>}{options.locations.filter((location) => location.id !== record?.id && (!values.unit || location.unit_id === Number(values.unit))).map((location) => <option value={location.id} key={location.id}>{location.name} — {options.location_types.find((type) => type.value === location.location_type)?.label || location.location_type}</option>)}</select></label>
            <label className="wide-field">Dirección o detalle<textarea rows={3} value={values.description || ''} onChange={(event) => update('description', event.target.value)} /></label>
          </>}
          {kind === 'vendors' && <>
            <label>Nombre *<input required maxLength={100} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Sitio web<input type="url" value={values.website || ''} onChange={(event) => update('website', event.target.value)} /></label>
          </>}
          {kind === 'models' && <>
            <label>Fabricante *<select required value={values.vendor || ''} onChange={(event) => update('vendor', event.target.value)}><option value="">Selecciona un fabricante</option>{record?.vendor && !options.vendors.some((vendor) => vendor.id === record.vendor) && <option value={record.vendor}>Fabricante #{record.vendor} (inactivo; se conserva)</option>}{options.vendors.map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}</select></label>
            <label>Nombre del modelo *<input required maxLength={120} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Familia<input maxLength={120} value={values.device_family || ''} onChange={(event) => update('device_family', event.target.value)} /></label>
            <label>Tipo de dispositivo<select value={values.device_type || 'other'} onChange={(event) => update('device_type', event.target.value)}>{options.device_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
            <label className="wide-field">Notas<textarea rows={3} value={values.notes || ''} onChange={(event) => update('notes', event.target.value)} /></label>
          </>}
          {kind === 'locations' && !options.units.length && <p className="form-notice wide-field">Registra primero una unidad institucional.</p>}
          {kind === 'models' && !options.vendors.length && <p className="form-notice wide-field">Registra primero un fabricante.</p>}
          <label className="demo-check"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />Registro activo</label>
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || (kind === 'locations' && !options.units.length) || (kind === 'models' && !options.vendors.length)}>{saving ? 'Guardando...' : 'Guardar'}</button></div>
        </form>
      </section>
    </div>
  )
}

function DeviceForm({ device, options, saving, onCancel, onSubmit }: {
  device?: InventoryDevice
  options: DeviceOptions
  saving: boolean
  onCancel: () => void
  onSubmit: (values: DeviceFormValues, deviceId?: number, changedFields?: Array<keyof DeviceFormValues>) => Promise<void>
}) {
  const initialValues: DeviceFormValues = {
    name: device?.name || '',
    hostname: device?.hostname || '',
    management_ip: device?.management_ip || '',
    serial_number: device?.serial_number || '',
    asset_code: device?.asset_code || '',
    unit: device ? String(device.unit_id) : '',
    location: device?.location_id ? String(device.location_id) : '',
    vendor: device?.vendor_id ? String(device.vendor_id) : '',
    model: device?.model_id ? String(device.model_id) : '',
    device_type: device?.device_type || 'other',
    status: device?.status || 'unknown',
    criticality: device?.criticality || 'medium',
    description: device?.description || '',
    is_demo: device?.is_demo || false,
  }
  const [values, setValues] = useState<DeviceFormValues>(initialValues)
  const availableLocations = options.locations.filter((location) => !values.unit || location.unit_id === Number(values.unit))
  const availableModels = options.models.filter((model) => !values.vendor || model.vendor_id === Number(values.vendor))

  function update<K extends keyof DeviceFormValues>(key: K, value: DeviceFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const changedFields = (Object.keys(values) as Array<keyof DeviceFormValues>)
      .filter((key) => values[key] !== initialValues[key])
    void onSubmit(values, device?.id, changedFields)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal" role="dialog" aria-modal="true" aria-labelledby="device-form-title">
        <div className="modal-heading"><div><p className="eyebrow">Inventario</p><h2 id="device-form-title">{device ? 'Editar dispositivo' : 'Agregar dispositivo'}</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        {!device && !options.units.length && <div className="form-notice">No hay unidades activas. Crea una unidad primero desde el administrador de Django.</div>}
        <form className="device-form" onSubmit={submit}>
          <label>Nombre *<input required maxLength={150} value={values.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label>Hostname<input maxLength={150} value={values.hostname} onChange={(event) => update('hostname', event.target.value)} /></label>
          <label>IP de administración<input type="text" value={values.management_ip} onChange={(event) => update('management_ip', event.target.value)} placeholder="IPv4 o IPv6" /></label>
          <label>Unidad institucional *<select required value={values.unit} onChange={(event) => setValues((current) => ({ ...current, unit: event.target.value, location: '' }))}><option value="">Selecciona una unidad</option>{device && !options.units.some((unit) => unit.id === device.unit_id) && <option value={device.unit_id}>{device.unit__name} (inactiva; se conserva)</option>}{options.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>
          <label>Ubicación<select value={values.location} onChange={(event) => update('location', event.target.value)}><option value="">Sin ubicación</option>{device?.location_id && !availableLocations.some((location) => location.id === device.location_id) && <option value={device.location_id}>{device.location__name} (inactiva; se conserva)</option>}{availableLocations.map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
          <label>Fabricante<select value={values.vendor} onChange={(event) => setValues((current) => ({ ...current, vendor: event.target.value, model: '' }))}><option value="">Sin fabricante</option>{device?.vendor_id && !options.vendors.some((vendor) => vendor.id === device.vendor_id) && <option value={device.vendor_id}>{device.vendor__name} (inactivo; se conserva)</option>}{options.vendors.map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}</select></label>
          <label>Modelo<select value={values.model} onChange={(event) => { const model = options.models.find((item) => item.id === Number(event.target.value)); setValues((current) => ({ ...current, model: event.target.value, ...(model ? { device_type: model.device_type } : {}) })) }}><option value="">Sin modelo</option>{device?.model_id && !availableModels.some((model) => model.id === device.model_id) && <option value={device.model_id}>{device.model__name} (inactivo; se conserva)</option>}{availableModels.map((model) => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
          <label>Tipo<select value={values.device_type} onChange={(event) => update('device_type', event.target.value)}>{options.device_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Estado<select value={values.status} onChange={(event) => update('status', event.target.value)}>{options.statuses.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Criticidad<select value={values.criticality} onChange={(event) => update('criticality', event.target.value)}>{options.criticalities.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Número de serie<input maxLength={120} value={values.serial_number} onChange={(event) => update('serial_number', event.target.value)} /></label>
          <label>Código patrimonial<input maxLength={80} value={values.asset_code} onChange={(event) => update('asset_code', event.target.value)} /></label>
          <label className="wide-field">Descripción<textarea rows={3} value={values.description} onChange={(event) => update('description', event.target.value)} /></label>
          <label className="demo-check"><input type="checkbox" checked={values.is_demo} onChange={(event) => update('is_demo', event.target.checked)} />Registro de demostración</label>
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || (!device && !options.units.length)}>{saving ? 'Guardando...' : device ? 'Guardar cambios' : 'Guardar dispositivo'}</button></div>
        </form>
      </section>
    </div>
  )
}

function DeviceTable({ devices, canEdit, saving, onEdit, onView, onDeactivate }: {
  devices: InventoryDevice[]
  canEdit: boolean
  saving: boolean
  onEdit: (device: InventoryDevice) => void
  onView: (device: InventoryDevice) => void
  onDeactivate: (device: InventoryDevice) => void
}) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(devices.length / tablePageSize))
  const currentPage = Math.min(page, pageCount)
  const pageDevices = devices.slice((currentPage - 1) * tablePageSize, currentPage * tablePageSize)
  if (!devices.length) return <div className="empty-state"><Boxes size={30} /><h3>No se encontraron dispositivos</h3><p>Verifica el inventario o cambia el término de búsqueda.</p></div>
  return (
    <>
      <div className="table-wrap"><table><thead><tr><th>Dispositivo</th><th>Ubicación</th><th>Fabricante / modelo</th><th>Dirección</th><th>Estado</th><th>Tipo</th><th>Acciones</th></tr></thead><tbody>{pageDevices.map((device) => <tr key={device.id}><td><div className="device-name"><div className="device-icon"><Network size={17} /></div><div><strong>{device.name}</strong><span>{device.hostname || 'Sin hostname'}</span>{device.is_demo && <span className="status demo">DEMO</span>}</div></div></td><td>{device.location__name || device.unit__name}</td><td><div className="table-entity"><strong>{device.vendor__name || 'Sin fabricante'}</strong><span>{device.model__name || 'Sin modelo'}</span></div></td><td><code>{device.management_ip || 'Sin asignar'}</code></td><td><span className={`status ${device.status === 'active' ? 'success' : ''}`}>{statusLabels[device.status] || device.status}</span></td><td>{deviceTypeLabels[device.device_type] || device.device_type}</td><td className="action-cell"><button className="table-action-button detail" type="button" onClick={() => onView(device)}><Eye size={15} aria-hidden="true" /><span>Detalle</span></button>{canEdit && <><button className="table-action-button edit" type="button" onClick={() => onEdit(device)}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>{device.status !== 'retired' && <button className="table-action-button deactivate" type="button" disabled={saving} onClick={() => onDeactivate(device)}><Ban size={15} aria-hidden="true" /><span>Desactivar</span></button>}</>}</td></tr>)}</tbody></table></div>
      <TablePagination page={currentPage} pageCount={pageCount} total={devices.length} onChange={setPage} />
    </>
  )
}

function AdministrationPanel({ user, search, view }: { user: User; search: string; view: 'users' | 'roles' }) {
  const canViewUsers = user.can_view_users
  const canViewRoles = user.can_view_roles
  const canAssignRoles = user.can_change_roles && canViewRoles
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [roles, setRoles] = useState<ManagedRole[]>([])
  const [permissions, setPermissions] = useState<ManagedPermission[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [userForm, setUserForm] = useState<ManagedUser | 'new' | null>(null)
  const [roleForm, setRoleForm] = useState<ManagedRole | 'new' | null>(null)
  const [userStatusFilter, setUserStatusFilter] = useState('true')
  const [userAccessFilter, setUserAccessFilter] = useState('')
  const [userGroupFilter, setUserGroupFilter] = useState('')
  const [roleAppFilter, setRoleAppFilter] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        if (view === 'users' && canViewUsers) {
          const result = await api<{ users: ManagedUser[] }>('/api/accounts/users/')
          if (!cancelled) setUsers(result.users)
          if (canViewRoles) {
            const roleResult = await api<{ roles: ManagedRole[]; permissions: ManagedPermission[] }>('/api/accounts/roles/')
            if (!cancelled) {
              setRoles(roleResult.roles)
              setPermissions(roleResult.permissions)
            }
          }
        } else if (view === 'roles' && canViewRoles) {
          const result = await api<{ roles: ManagedRole[]; permissions: ManagedPermission[] }>('/api/accounts/roles/')
          if (!cancelled) {
            setRoles(result.roles)
            setPermissions(result.permissions)
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar la administración.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [view, canViewUsers, canViewRoles])

  async function saveUser(values: ManagedUserPayload, userId?: number) {
    setSaving(true)
    setError('')
    try {
      const path = userId ? `/api/accounts/users/${userId}/` : '/api/accounts/users/'
      const result = await api<{ user: ManagedUser }>(path, {
        method: userId ? 'PATCH' : 'POST',
        body: JSON.stringify(values),
      })
      setUsers((current) => userId
        ? current.map((item) => item.id === userId ? result.user : item)
        : [...current, result.user].sort((a, b) => a.username.localeCompare(b.username)))
      setUserForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivateUser(record: ManagedUser) {
    if (record.id === user.id || !record.is_active || (record.is_superuser && !user.is_superuser)) return
    if (!window.confirm(`¿Desactivar al usuario "${record.username}"? Su cuenta se conservará y podrás consultarla con el filtro de inactivos.`)) return
    setSaving(true)
    setError('')
    try {
      const result = await api<{ user: ManagedUser }>(`/api/accounts/users/${record.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: false }),
      })
      setUsers((current) => current.map((item) => item.id === record.id ? result.user : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desactivar el usuario.')
    } finally {
      setSaving(false)
    }
  }

  async function saveRole(values: { name: string; permission_ids?: number[] }, roleId?: number) {
    setSaving(true)
    setError('')
    try {
      const path = roleId ? `/api/accounts/roles/${roleId}/` : '/api/accounts/roles/'
      const result = await api<ManagedRole>(path, {
        method: roleId ? 'PATCH' : 'POST',
        body: JSON.stringify(values),
      })
      setRoles((current) => roleId
        ? current.map((item) => item.id === roleId ? result : item)
        : [...current, result].sort((a, b) => a.name.localeCompare(b.name)))
      setRoleForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el rol.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteRole(role: ManagedRole) {
    if (role.is_protected || role.member_count > 0) return
    if (!window.confirm(`¿Eliminar el rol "${role.name}"? Esta acción no se puede deshacer.`)) return
    setSaving(true)
    setError('')
    try {
      await api<void>(`/api/accounts/roles/${role.id}/`, { method: 'DELETE' })
      setRoles((current) => current.filter((item) => item.id !== role.id))
      setUsers((current) => current.map((item) => ({
        ...item,
        groups: item.groups.filter((group) => group.id !== role.id),
      })))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el rol.')
    } finally {
      setSaving(false)
    }
  }

  const filteredUsers = users.filter((item) =>
    `${item.username} ${item.first_name} ${item.last_name} ${item.email} ${item.groups.map((group) => group.name).join(' ')}`
      .toLowerCase()
      .includes(search.toLowerCase())
    && (!userStatusFilter || String(item.is_active) === userStatusFilter)
    && (!userAccessFilter || (userAccessFilter === 'superuser'
      ? item.is_superuser
      : userAccessFilter === 'admin'
        ? item.is_staff && !item.is_superuser
        : !item.is_staff && !item.is_superuser))
    && (!userGroupFilter || item.groups.some((group) => String(group.id) === userGroupFilter)),
  )
  const filteredRoles = roles.filter((role) =>
    `${role.name} ${permissions.filter((permission) => role.permission_ids.includes(permission.id)).map((permission) => permission.name).join(' ')}`
      .toLowerCase()
      .includes(search.toLowerCase())
    && (!roleAppFilter || permissions.some((permission) =>
      permission.app_label === roleAppFilter && role.permission_ids.includes(permission.id),
    )),
  )
  const userGroups = [...new Map(users.flatMap((item) => item.groups).map((group) => [group.id, group])).values()]

  return (
    <section className="panel full-panel administration-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Seguridad</p>
          <h1>{view === 'users' ? 'Usuarios' : 'Roles y permisos'}</h1>
        </div>
        {view === 'users' && user.can_add_users && <button className="add-device-button" onClick={() => setUserForm('new')}><Plus size={17} />Agregar usuario</button>}
        {view === 'roles' && user.can_add_roles && <button className="add-device-button" onClick={() => setRoleForm('new')}><Plus size={17} />Agregar rol</button>}
      </div>
      {error && !userForm && !roleForm && <div className="error-banner admin-error">{error}</div>}
      {loading
        ? <div className="loading">Cargando administración...</div>
        : view === 'users'
          ? <>
            <div className="filter-bar" aria-label="Filtros de usuarios">
              <select aria-label="Filtrar usuarios por estado" value={userStatusFilter} onChange={(event) => setUserStatusFilter(event.target.value)}>
                <option value="true">Activos</option><option value="false">Inactivos</option><option value="">Todos los estados</option>
              </select>
              <select aria-label="Filtrar usuarios por acceso" value={userAccessFilter} onChange={(event) => setUserAccessFilter(event.target.value)}>
                <option value="">Todos los accesos</option><option value="superuser">Superusuarios</option><option value="admin">Django Admin</option><option value="app">Solo aplicación</option>
              </select>
              <select aria-label="Filtrar usuarios por rol" value={userGroupFilter} onChange={(event) => setUserGroupFilter(event.target.value)}>
                <option value="">Todos los roles</option>{userGroups.map((group) => <option value={group.id} key={group.id}>{group.name}</option>)}
              </select>
            </div>
            {filteredUsers.length
              ? <div className="table-wrap">
              <table>
                <thead><tr><th>Usuario</th><th>Correo</th><th>Roles</th><th>Estado</th><th>Acceso</th>{user.can_change_users && <th>Acciones</th>}</tr></thead>
                <tbody>{filteredUsers.map((item) => <tr key={item.id}>
                  <td><div className="table-entity"><strong>{item.username}</strong><span>{`${item.first_name} ${item.last_name}`.trim() || 'Sin nombre'}</span></div></td>
                  <td>{item.email || 'Sin correo'}</td>
                  <td>{item.groups.length ? item.groups.map((group) => <span className="role-chip" key={group.id}>{group.name}</span>) : 'Sin rol asignado'}</td>
                  <td><span className={`status ${item.is_active ? 'success' : ''}`}>{item.is_active ? 'Activo' : 'Inactivo'}</span></td>
                  <td>{item.is_superuser ? 'Superusuario' : item.is_staff ? 'Django Admin' : 'Aplicación'}</td>
                  {user.can_change_users && <td className="action-cell">{(!item.is_superuser || user.is_superuser) && <>
                    <button className="table-action-button edit" type="button" onClick={() => setUserForm(item)}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>
                    {item.is_active && item.id !== user.id && <button className="table-action-button deactivate" type="button" onClick={() => void deactivateUser(item)} disabled={saving}><Ban size={15} aria-hidden="true" /><span>Desactivar</span></button>}
                  </>}</td>}
                </tr>)}</tbody>
              </table>
            </div>
            : <div className="empty-state"><Users size={28} /><h3>No hay usuarios para mostrar</h3><p>Agrega un usuario o cambia la búsqueda o los filtros.</p></div>}
          </>
          : <>
            <div className="filter-bar" aria-label="Filtros de roles">
            <select aria-label="Filtrar roles por aplicación" value={roleAppFilter} onChange={(event) => setRoleAppFilter(event.target.value)}>
              <option value="">Permisos de todas las aplicaciones</option>
              {[...new Set(permissions.map((permission) => permission.app_label))].sort().map((appLabel) => <option value={appLabel} key={appLabel}>{appLabel}</option>)}
            </select>
            </div>
            {filteredRoles.length
            ? <div className="table-wrap">
              <table>
              <thead><tr><th>Rol</th><th>Usuarios asignados</th><th>Permisos</th>{(user.can_change_roles || user.can_delete_roles) && <th>Acciones</th>}</tr></thead>
                <tbody>{filteredRoles.map((role) => <tr key={role.id}>
                  <td><strong className="catalog-name">{role.name}</strong></td>
                  <td>{role.member_count}</td>
                  <td>{role.permission_ids.length} permisos</td>
                {(user.can_change_roles || user.can_delete_roles) && <td className="action-cell">
                  {user.can_change_roles && <button className="table-action-button edit" type="button" onClick={() => setRoleForm(role)}><Pencil size={15} aria-hidden="true" /><span>Editar</span></button>}
                  <button
                    className="table-action-button deactivate"
                    type="button"
                    disabled={saving || !user.can_delete_roles || role.is_protected || role.member_count > 0}
                    title={!user.can_delete_roles ? 'Necesitas el permiso para eliminar roles.' : role.is_protected ? 'Rol protegido del sistema.' : role.member_count > 0 ? `No se puede eliminar: tiene ${role.member_count} usuarios asignados.` : 'Eliminar rol'}
                    onClick={() => void deleteRole(role)}
                  ><Trash2 size={15} aria-hidden="true" /><span>Eliminar</span></button>
                </td>}
                </tr>)}</tbody>
              </table>
            </div>
            : <div className="empty-state"><Shield size={28} /><h3>No hay roles para mostrar</h3><p>Agrega un rol o cambia la búsqueda o los filtros.</p></div>}
          </>}
      {userForm && <ManagedUserForm
        record={userForm === 'new' ? undefined : userForm}
        roles={roles}
        canAssignRoles={canAssignRoles}
        canManageStaff={user.is_superuser}
        currentUserId={user.id}
        saving={saving}
        error={error}
        onCancel={() => setUserForm(null)}
        onSubmit={saveUser}
      />}
      {roleForm && <ManagedRoleForm
        record={roleForm === 'new' ? undefined : roleForm}
        permissions={permissions}
        canEditPermissions={user.can_change_roles}
        saving={saving}
        error={error}
        onCancel={() => setRoleForm(null)}
        onSubmit={saveRole}
      />}
    </section>
  )
}

type ManagedUserPayload = {
  username: string
  first_name: string
  last_name: string
  email: string
  password?: string
  is_active: boolean
  is_staff?: boolean
  group_ids?: number[]
}

function ManagedUserForm({ record, roles, canAssignRoles, canManageStaff, currentUserId, saving, error, onCancel, onSubmit }: {
  record?: ManagedUser
  roles: ManagedRole[]
  canAssignRoles: boolean
  canManageStaff: boolean
  currentUserId: number
  saving: boolean
  error: string
  onCancel: () => void
  onSubmit: (values: ManagedUserPayload, userId?: number) => Promise<void>
}) {
  const [username, setUsername] = useState(record?.username || '')
  const [firstName, setFirstName] = useState(record?.first_name || '')
  const [lastName, setLastName] = useState(record?.last_name || '')
  const [email, setEmail] = useState(record?.email || '')
  const [password, setPassword] = useState('')
  const [isActive, setIsActive] = useState(record?.is_active ?? true)
  const [isStaff, setIsStaff] = useState(record?.is_staff ?? false)
  const [groupIds, setGroupIds] = useState<number[]>(record?.groups.map((group) => group.id) || [])

  function submit(event: FormEvent) {
    event.preventDefault()
    const values: ManagedUserPayload = {
      username,
      first_name: firstName,
      last_name: lastName,
      email,
      is_active: isActive,
    }
    if (password) values.password = password
    if (canAssignRoles) values.group_ids = groupIds
    if (canManageStaff) values.is_staff = isStaff
    void onSubmit(values, record?.id)
  }

  function toggleGroup(groupId: number) {
    setGroupIds((current) => current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId])
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal" role="dialog" aria-modal="true" aria-labelledby="managed-user-title">
        <div className="modal-heading"><div><p className="eyebrow">Administrar usuarios</p><h2 id="managed-user-title">{record ? 'Editar usuario' : 'Crear usuario'}</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        {error && <div className="error-banner">{error}</div>}
        <form className="device-form" onSubmit={submit}>
          <label>Nombre de usuario *<input required maxLength={150} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" /></label>
          <label>Correo electrónico<input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Nombres<input maxLength={150} value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
          <label>Apellidos<input maxLength={150} value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
          <label className="wide-field">{record ? 'Nueva contraseña (opcional)' : 'Contraseña *'}<input type="password" required={!record} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></label>
          <label className="demo-check"><input type="checkbox" checked={isActive} disabled={record?.id === currentUserId && isActive} onChange={(event) => setIsActive(event.target.checked)} />Cuenta activa</label>
          {canManageStaff && <label className="demo-check"><input type="checkbox" checked={isStaff} onChange={(event) => setIsStaff(event.target.checked)} />Acceso a Django Admin</label>}
          {canAssignRoles
            ? <div className="wide-field"><strong className="field-title">Roles</strong><div className="choice-list">{roles.map((role) => <label className="choice-item" key={role.id}><input type="checkbox" checked={groupIds.includes(role.id)} onChange={() => toggleGroup(role.id)} />{role.name}</label>)}</div></div>
            : record && <p className="wide-field form-notice">Roles actuales: {record.groups.map((group) => group.name).join(', ') || 'ninguno'}. Para asignarlos, necesitas poder consultar y modificar los roles.</p>}
          {record?.id === currentUserId && isActive && <p className="wide-field form-notice">No puedes desactivar tu propia cuenta.</p>}
          {record?.is_superuser && <p className="wide-field form-notice">Esta cuenta es superusuario. Su privilegio de superusuario no se modifica desde React.</p>}
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Guardando...' : 'Guardar usuario'}</button></div>
        </form>
      </section>
    </div>
  )
}

function ManagedRoleForm({ record, permissions, canEditPermissions, saving, error, onCancel, onSubmit }: {
  record?: ManagedRole
  permissions: ManagedPermission[]
  canEditPermissions: boolean
  saving: boolean
  error: string
  onCancel: () => void
  onSubmit: (values: { name: string; permission_ids?: number[] }, roleId?: number) => Promise<void>
}) {
  const [name, setName] = useState(record?.name || '')
  const [permissionIds, setPermissionIds] = useState<number[]>(record?.permission_ids || [])
  const permissionGroups = permissions.reduce<Record<string, ManagedPermission[]>>((groups, permission) => {
    groups[permission.app_label] = [...(groups[permission.app_label] || []), permission]
    return groups
  }, {})
  const appLabels: Record<string, string> = {
    accounts: 'Usuarios',
    auth: 'Autenticación y roles',
    backups: 'Respaldos',
    inventory: 'Inventario',
  }
  const allPermissionIds = permissions.map((permission) => permission.id)
  const allPermissionsSelected = allPermissionIds.length > 0
    && allPermissionIds.every((id) => permissionIds.includes(id))

  function togglePermission(permissionId: number) {
    setPermissionIds((current) => current.includes(permissionId)
      ? current.filter((id) => id !== permissionId)
      : [...current, permissionId])
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const values: { name: string; permission_ids?: number[] } = { name }
    if (canEditPermissions) values.permission_ids = permissionIds
    void onSubmit(values, record?.id)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal role-modal" role="dialog" aria-modal="true" aria-labelledby="managed-role-title">
        <div className="modal-heading"><div><p className="eyebrow">Administrar roles</p><h2 id="managed-role-title">{record ? 'Editar rol' : 'Crear rol'}</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        {error && <div className="error-banner">{error}</div>}
        <form className="device-form" onSubmit={submit}>
          <label className="wide-field">Nombre del rol *<input required maxLength={150} value={name} onChange={(event) => setName(event.target.value)} /></label>
          {canEditPermissions
            ? <div className="wide-field permission-groups">
              <div className="permission-selector-heading">
                <strong className="field-title">Permisos</strong>
                <button
                  className="permission-selection-button"
                  type="button"
                  aria-pressed={allPermissionsSelected}
                  disabled={!allPermissionIds.length}
                  onClick={() => setPermissionIds((current) => togglePermissionSelection(current, allPermissionIds))}
                >{allPermissionsSelected ? 'Quitar todos' : 'Seleccionar todos'}</button>
              </div>
              {Object.entries(permissionGroups).map(([appLabel, appPermissions]) => <section className="permission-group" key={appLabel}>
                <div className="permission-group-heading">
                  <h3>{appLabels[appLabel] || appLabel}</h3>
                  <button
                    className="permission-selection-button"
                    type="button"
                    aria-pressed={appPermissions.every((permission) => permissionIds.includes(permission.id))}
                    onClick={() => setPermissionIds((current) => togglePermissionSelection(current, appPermissions.map((permission) => permission.id)))}
                  >{appPermissions.every((permission) => permissionIds.includes(permission.id)) ? 'Quitar todos' : 'Seleccionar todos'}</button>
                </div>
                <div className="choice-list">{appPermissions.map((permission) => <label className="choice-item" key={permission.id}><input type="checkbox" checked={permissionIds.includes(permission.id)} onChange={() => togglePermission(permission.id)} />{permission.name}</label>)}</div>
              </section>)}
            </div>
            : <p className="wide-field form-notice">No tienes permiso para modificar los permisos del rol.</p>}
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Guardando...' : 'Guardar rol'}</button></div>
        </form>
      </section>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authError, setAuthError] = useState('')
  const [theme, setTheme] = useState<Theme>(() =>
    window.localStorage.getItem('sigred-theme') === 'dark' ? 'dark' : 'light',
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('sigred-theme', theme)
  }, [theme])

  useEffect(() => {
    api<User>('/api/auth/me/')
      .then(setUser)
      .catch((err) => {
        setUser(null)
        if (!(err instanceof ApiError && err.status === 403)) {
          setAuthError(err instanceof Error ? err.message : 'No se pudo conectar con SIGRED.')
        }
      })
  }, [])

  return user
    ? <AppShell
      user={user}
      theme={theme}
      onToggleTheme={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
      onLogout={() => setUser(null)}
    />
    : <Login initialError={authError} onLogin={setUser} />
}
