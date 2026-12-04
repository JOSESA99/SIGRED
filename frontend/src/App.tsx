import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Boxes,
  Ban,
  ChevronDown,
  ChevronRight,
  Eye,
  History,
  LayoutDashboard,
  LogOut,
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
  can_view_runs: boolean
  can_execute_backups: boolean
  can_view_users: boolean
  can_add_users: boolean
  can_change_users: boolean
  can_view_roles: boolean
  can_add_roles: boolean
  can_change_roles: boolean
  can_delete_roles: boolean
  can_manage_direct_permissions: boolean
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
  direct_permission_ids: number[]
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

type Policy = {
  id: number
  name: string
  description: string
  is_active: boolean
  default_retry_count: number
  default_timeout_seconds: number
  assignment_count: number
  run_count: number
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
  attempts: {
    id: number
    device_id: number
    device_name: string
    status: string
    error_code: string
    error_message: string
  }[]
}

const statusLabels: Record<string, string> = {
  active: 'Activo',
  planned: 'Planificado',
  maintenance: 'Mantenimiento',
  retired: 'Retirado',
  unknown: 'Desconocido',
  pending: 'Pendiente',
  running: 'En cola / ejecución',
  success: 'Exitosa',
  partial: 'Parcial',
  failed: 'Fallida',
  canceled: 'Cancelada',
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

function Login({ onLogin, initialError }: { onLogin: (user: User) => void; initialError: string }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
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
        <div className="brand-mark"><Network size={28} /></div>
        <p className="eyebrow">UNSM - OTI</p>
        <h1>SIGRED</h1>
        <p className="login-subtitle">Sistema de Gestión de Red</p>
        <form onSubmit={submit}>
          <label htmlFor="username">Usuario</label>
          <input id="username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" />
          <label htmlFor="password">Contraseña</label>
          <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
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
  const [inventoryMenuOpen, setInventoryMenuOpen] = useState(false)
  const [securityMenuOpen, setSecurityMenuOpen] = useState(false)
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
  const [savingDevice, setSavingDevice] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [inventory, deviceData, policyData, runData] = await Promise.all([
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
        ])
        if (!cancelled) {
          setTotals(inventory.totals)
          setDevices(deviceData.devices)
          setPolicies(policyData.policies)
          setRuns(runData.runs)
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
    if (!window.confirm('¿Solicitar a Oxidized una captura para los dispositivos habilitados de esta política?')) return
    setBusyPolicy(policyId)
    setError('')
    try {
      const result = await api<{ run: BackupRun }>(`/api/backups/policies/${policyId}/runs/`, { method: 'POST' })
      setRuns((current) => [result.run, ...current.filter((run) => run.id !== result.run.id)].slice(0, 20))
      setPolicies((current) => current.map((policy) => policy.id === policyId ? { ...policy, run_count: policy.run_count + 1 } : policy))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo solicitar la captura.')
    } finally {
      setBusyPolicy(null)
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
          <button className={section === 'backups' ? 'active' : ''} onClick={() => setSection('backups')} disabled={!user.can_view_backups}><History size={19} />Respaldos</button>
          <button className={section === 'settings' ? 'active' : ''} onClick={() => setSection('settings')}><Settings size={19} />Configuración</button>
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
            <div className="user-chip"><div className="avatar">{(user.first_name || user.username).charAt(0).toUpperCase()}</div><div><strong>{user.first_name || user.username}</strong><span>{user.is_superuser ? 'Administrador' : 'Usuario'}</span></div></div>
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
              {section === 'backups' && <section className="panel full-panel">
                <div className="panel-heading"><div><p className="eyebrow">Respaldos</p><h1>Políticas y ejecuciones</h1></div></div>
                {!user.oxidized_enabled && <div className="info-banner">Integración con Oxidized desactivada. No se enviarán solicitudes hasta autorizar y habilitar la prueba.</div>}
                <div className="pilot-notice">Antes de una prueba real, confirma autorización de OTI, dispositivo piloto, protocolo de solo lectura y credenciales con privilegio mínimo. Los dispositivos demo no se pueden enviar a Oxidized.</div>
                <div className="policy-grid">{policies.map((policy) => <article className="policy-card" key={policy.id}><div className="policy-title"><h3>{policy.name}</h3><span className={policy.is_active ? 'status success' : 'status'}>{policy.is_active ? 'Activa' : 'Inactiva'}</span></div><p>{policy.description || 'Sin descripción'}</p><div className="policy-meta"><span>{policy.assignment_count} dispositivos</span><span>{policy.run_count} ejecuciones</span></div><button className="queue-button" onClick={() => triggerPolicy(policy.id)} disabled={!user.can_execute_backups || !user.oxidized_enabled || !policy.is_active || busyPolicy !== null}>{busyPolicy === policy.id ? 'Enviando...' : user.can_execute_backups ? 'Solicitar captura' : 'Sin permiso de ejecución'}</button></article>)}</div>
                <div className="run-history"><div className="panel-heading"><div><p className="eyebrow">Actividad reciente</p><h2>Historial de ejecuciones</h2></div></div>{runs.length ? <div className="run-list">{runs.map((run) => <article className="run-row" key={run.id}><div><strong>{run.policy_name}</strong><span>#{run.id} · {new Date(run.created_at).toLocaleString('es-PE')}</span><small>{run.summary}</small>{run.attempts.map((attempt) => <small key={attempt.id}>{attempt.device_name}: {statusLabels[attempt.status] || attempt.status}{attempt.error_message ? ` - ${attempt.error_message}` : ''}</small>)}</div><span className={`status ${run.status === 'success' ? 'success' : ''}`}>{statusLabels[run.status] || run.status}</span></article>)}</div> : <div className="empty-state"><History size={28} /><p>Aún no hay ejecuciones registradas.</p></div>}</div>
              </section>}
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
  const [connectionResult, setConnectionResult] = useState<{ connected: boolean; message: string } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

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

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (newPassword !== confirmPassword) {
      setError('La nueva contraseña y su confirmación no coinciden.')
      return
    }
    setSavingPassword(true)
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
      setSavingPassword(false)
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

          {user.can_view_backup_settings && settingsForm && <section className="panel settings-card">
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
                <input type="email" maxLength={254} value={settingsForm.failure_notification_email} disabled={!user.can_change_backup_settings} onChange={(event) => setSettingsForm((current) => current && ({ ...current, failure_notification_email: event.target.value }))} />
              </label>
              <p className="wide-field settings-hint">El límite de reintentos se guarda, pero el ejecutor automático todavía no está implementado. El correo se guarda como destinatario; el envío requiere un backend Django de correo configurado.</p>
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

          <section className="panel settings-card">
            <div className="panel-heading"><div><p className="eyebrow">Cuenta personal</p><h2>Cambiar contraseña</h2></div></div>
            <form className="device-form settings-form" onSubmit={(event) => void changePassword(event)}>
              <label className="wide-field">Contraseña actual
                <input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              </label>
              <label>Nueva contraseña
                <input type="password" autoComplete="new-password" required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              </label>
              <label>Confirmar nueva contraseña
                <input type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
              </label>
              <div className="form-actions"><button className="primary-button" type="submit" disabled={savingPassword}>{savingPassword ? 'Actualizando...' : 'Actualizar contraseña'}</button></div>
            </form>
          </section>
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
  const canManageDirectPermissions = user.can_manage_direct_permissions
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
          if (canManageDirectPermissions) {
            const permissionResult = await api<{ permissions: ManagedPermission[] }>('/api/accounts/permissions/')
            if (!cancelled) setPermissions(permissionResult.permissions)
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
  }, [view, canViewUsers, canViewRoles, canManageDirectPermissions])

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
        permissions={permissions}
        canAssignRoles={canAssignRoles}
        canManageDirectPermissions={canManageDirectPermissions}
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
  permission_ids?: number[]
}

function ManagedUserForm({ record, roles, permissions, canAssignRoles, canManageDirectPermissions, canManageStaff, currentUserId, saving, error, onCancel, onSubmit }: {
  record?: ManagedUser
  roles: ManagedRole[]
  permissions: ManagedPermission[]
  canAssignRoles: boolean
  canManageDirectPermissions: boolean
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
  const [permissionIds, setPermissionIds] = useState<number[]>(record?.direct_permission_ids || [])
  const permissionGroups = permissions.reduce<Record<string, ManagedPermission[]>>((groups, permission) => {
    groups[permission.app_label] = [...(groups[permission.app_label] || []), permission]
    return groups
  }, {})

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
    if (canManageDirectPermissions) values.permission_ids = permissionIds
    if (canManageStaff) values.is_staff = isStaff
    void onSubmit(values, record?.id)
  }

  function toggleGroup(groupId: number) {
    setGroupIds((current) => current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId])
  }

  function togglePermission(permissionId: number) {
    setPermissionIds((current) => current.includes(permissionId)
      ? current.filter((id) => id !== permissionId)
      : [...current, permissionId])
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
          {canManageDirectPermissions && <div className="wide-field permission-groups">
            <strong className="field-title">Permisos directos del usuario</strong>
            <p className="form-notice">Estos permisos se asignan solo a esta cuenta y se suman a los permisos de sus roles.</p>
            {Object.entries(permissionGroups).map(([appLabel, appPermissions]) => <section className="permission-group" key={appLabel}>
              <h3>{appLabel}</h3>
              <div className="choice-list">{appPermissions.map((permission) => <label className="choice-item" key={permission.id}><input type="checkbox" checked={permissionIds.includes(permission.id)} onChange={() => togglePermission(permission.id)} />{permission.name}</label>)}</div>
            </section>)}
          </div>}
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
