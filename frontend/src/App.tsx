import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Activity,
  Boxes,
  ChevronRight,
  History,
  LayoutDashboard,
  LogOut,
  Network,
  Plus,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react'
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
  can_manage_catalogs: boolean
  can_view_backups: boolean
  can_view_runs: boolean
  can_execute_backups: boolean
  oxidized_enabled: boolean
}

type InventoryDevice = {
  id: number
  name: string
  hostname: string
  management_ip: string | null
  status: string
  criticality: string
  is_demo: boolean
  unit__name: string
  location__name: string | null
  vendor__name: string | null
  model__name: string | null
}

type Choice = { value: string; label: string }
type NamedOption = { id: number; name: string }
type CatalogKind = 'units' | 'locations' | 'vendors' | 'models'
type InventoryView = 'devices' | CatalogKind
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
  { id: 'devices', label: 'Dispositivos', description: 'Equipos registrados para respaldos y monitoreo.' },
  { id: 'units', label: 'Unidades institucionales', description: 'Facultades, oficinas y otras unidades de la universidad.' },
  { id: 'locations', label: 'Ubicaciones', description: 'Sedes, edificios, ambientes y racks asociados a una unidad.' },
  { id: 'vendors', label: 'Fabricantes', description: 'Fabricantes disponibles para los modelos de dispositivos.' },
  { id: 'models', label: 'Modelos', description: 'Modelos y tipos de equipos registrados por fabricante.' },
]
const catalogAddLabels: Record<CatalogKind, string> = {
  units: 'unidad',
  locations: 'ubicación',
  vendors: 'fabricante',
  models: 'modelo',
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
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const fieldErrors = Object.entries(data)
      .filter(([key]) => key !== 'detail')
      .flatMap(([field, messages]) =>
        (Array.isArray(messages) ? messages : [messages]).map((message) => `${field}: ${message}`),
      )
      .join(' ')
    throw new ApiError(data.detail || fieldErrors || 'No se pudo completar la operación.', response.status)
  }
  return data as T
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

function AppShell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [section, setSection] = useState<'overview' | 'inventory' | 'backups'>('overview')
  const [inventoryView, setInventoryView] = useState<InventoryView>('devices')
  const [search, setSearch] = useState('')
  const [devices, setDevices] = useState<InventoryDevice[]>([])
  const [policies, setPolicies] = useState<Policy[]>([])
  const [runs, setRuns] = useState<BackupRun[]>([])
  const [totals, setTotals] = useState({ total: 0, active: 0, demo: 0 })
  const [loading, setLoading] = useState(true)
  const [busyPolicy, setBusyPolicy] = useState<number | null>(null)
  const [deviceOptions, setDeviceOptions] = useState<DeviceOptions | null>(null)
  const [showDeviceForm, setShowDeviceForm] = useState(false)
  const [catalogForm, setCatalogForm] = useState<CatalogKind | null>(null)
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

  const visibleDevices = devices.filter((device) =>
    `${device.name} ${device.hostname} ${device.management_ip ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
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

  async function openDeviceForm() {
    setError('')
    try {
      const options = await api<DeviceOptions>('/api/inventory/options/')
      setDeviceOptions(options)
      setShowDeviceForm(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las opciones del inventario.')
    }
  }

  async function openCatalogForm(kind: CatalogKind) {
    setError('')
    try {
      const options = await api<DeviceOptions>('/api/inventory/options/')
      setDeviceOptions(options)
      setCatalogForm(kind)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los catálogos.')
    }
  }

  async function saveCatalog(kind: CatalogKind, values: Record<string, string>) {
    setSavingDevice(true)
    setError('')
    try {
      await api(`/api/inventory/catalogs/${kind}/`, {
        method: 'POST',
        body: JSON.stringify(values),
      })
      const options = await api<DeviceOptions>('/api/inventory/options/')
      setDeviceOptions(options)
      setCatalogForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el catálogo.')
    } finally {
      setSavingDevice(false)
    }
  }

  async function createDevice(values: DeviceFormValues) {
    setSavingDevice(true)
    setError('')
    try {
      await api('/api/inventory/devices/', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          unit: Number(values.unit),
          location: values.location ? Number(values.location) : null,
          vendor: values.vendor ? Number(values.vendor) : null,
          model: values.model ? Number(values.model) : null,
          management_ip: values.management_ip || null,
          serial_number: values.serial_number || null,
          asset_code: values.asset_code || null,
        }),
      })
      const [inventory, deviceData] = await Promise.all([
        api<{ totals: typeof totals }>('/api/inventory/summary/'),
        api<{ devices: InventoryDevice[] }>('/api/inventory/devices/'),
      ])
      setTotals(inventory.totals)
      setDevices(deviceData.devices)
      setShowDeviceForm(false)
      setSection('inventory')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el dispositivo.')
    } finally {
      setSavingDevice(false)
    }
  }

  const currentInventoryView = inventoryViews.find((view) => view.id === inventoryView) ?? inventoryViews[0]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark small"><Network size={20} /></div><div><strong>SIGRED</strong><span>OTI UNSM</span></div></div>
        <nav>
          <button className={section === 'overview' ? 'active' : ''} onClick={() => setSection('overview')}><LayoutDashboard size={19} />Resumen</button>
          <button className={section === 'inventory' ? 'active' : ''} onClick={() => setSection('inventory')} disabled={!user.can_view_inventory}><Boxes size={19} />Inventario</button>
          <button className={section === 'backups' ? 'active' : ''} onClick={() => setSection('backups')} disabled={!user.can_view_backups}><History size={19} />Respaldos</button>
          <button disabled><Activity size={19} />Monitoreo</button>
          <button disabled><ShieldCheck size={19} />Incidentes</button>
        </nav>
        <div className="sidebar-footer">
          <button disabled><Settings size={19} />Configuración</button>
          <button onClick={logout}><LogOut size={19} />Cerrar sesión</button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={section === 'inventory' ? `Buscar ${currentInventoryView.label.toLowerCase()}...` : 'Buscar dispositivo...'} /></div>
          <div className="user-chip"><div className="avatar">{(user.first_name || user.username).charAt(0).toUpperCase()}</div><div><strong>{user.first_name || user.username}</strong><span>{user.is_superuser ? 'Administrador' : 'Usuario'}</span></div></div>
        </header>

        <div className="content">
          {error && <div className="error-banner">{error}</div>}
          {loading ? <div className="loading">Cargando información...</div> : (
            <>
              {section === 'overview' && (
                <>
                  <div className="page-heading"><div><p className="eyebrow">Panel general</p><h1>Resumen de infraestructura</h1></div><span className="environment">Entorno de pruebas</span></div>
                  <section className="stats-grid">
                    <article><span>Dispositivos</span><strong>{totals.total}</strong><small>{totals.active} activos</small></article>
                    <article><span>Políticas</span><strong>{policies.length}</strong><small>{policies.filter((policy) => policy.is_active).length} activas</small></article>
                    <article><span>Ejecuciones</span><strong>{policies.reduce((sum, policy) => sum + policy.run_count, 0)}</strong><small>historial registrado</small></article>
                    <article><span>Datos demo</span><strong>{totals.demo}</strong><small>marcados como demostración</small></article>
                  </section>
                  {user.can_view_inventory && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Inventario</p><h2>Dispositivos recientes</h2></div><button onClick={() => setSection('inventory')}>Ver todos <ChevronRight size={16} /></button></div><DeviceTable devices={visibleDevices.slice(0, 6)} /></section>}
                </>
              )}
              {section === 'inventory' && <section className="panel full-panel inventory-panel">
                <nav className="inventory-tabs" aria-label="Submódulos del inventario">
                  {inventoryViews.map((view) => <button
                    key={view.id}
                    type="button"
                    aria-current={inventoryView === view.id ? 'page' : undefined}
                    className={inventoryView === view.id ? 'active' : ''}
                    onClick={() => setInventoryView(view.id)}
                  >{view.label}</button>)}
                </nav>
                <div className="panel-heading inventory-heading">
                  <div>
                    <p className="eyebrow">Inventario compartido / {currentInventoryView.label}</p>
                    <h1>{currentInventoryView.label}</h1>
                    <p className="section-description">{currentInventoryView.description}</p>
                  </div>
                  {inventoryView === 'devices'
                    ? user.can_add_devices && <button className="add-device-button" onClick={openDeviceForm}><Plus size={17} />Agregar dispositivo</button>
                    : user.can_manage_catalogs && <button className="add-device-button" onClick={() => openCatalogForm(inventoryView)}><Plus size={17} />Agregar {catalogAddLabels[inventoryView]}</button>}
                </div>
                {inventoryView === 'devices'
                  ? <DeviceTable devices={visibleDevices} />
                  : deviceOptions
                    ? <CatalogTable kind={inventoryView} options={deviceOptions} search={search} />
                    : <div className="loading">Cargando catálogo...</div>}
              </section>}
              {section === 'backups' && <section className="panel full-panel">
                <div className="panel-heading"><div><p className="eyebrow">Respaldos</p><h1>Políticas y ejecuciones</h1></div></div>
                {!user.oxidized_enabled && <div className="info-banner">Integración con Oxidized desactivada. No se enviarán solicitudes hasta autorizar y habilitar la prueba.</div>}
                <div className="pilot-notice">Antes de una prueba real, confirma autorización de OTI, dispositivo piloto, protocolo de solo lectura y credenciales con privilegio mínimo. Los dispositivos demo no se pueden enviar a Oxidized.</div>
                <div className="policy-grid">{policies.map((policy) => <article className="policy-card" key={policy.id}><div className="policy-title"><h3>{policy.name}</h3><span className={policy.is_active ? 'status success' : 'status'}>{policy.is_active ? 'Activa' : 'Inactiva'}</span></div><p>{policy.description || 'Sin descripción'}</p><div className="policy-meta"><span>{policy.assignment_count} dispositivos</span><span>{policy.run_count} ejecuciones</span></div><button className="queue-button" onClick={() => triggerPolicy(policy.id)} disabled={!user.can_execute_backups || !user.oxidized_enabled || !policy.is_active || busyPolicy !== null}>{busyPolicy === policy.id ? 'Enviando...' : user.can_execute_backups ? 'Solicitar captura' : 'Sin permiso de ejecución'}</button></article>)}</div>
                <div className="run-history"><div className="panel-heading"><div><p className="eyebrow">Actividad reciente</p><h2>Historial de ejecuciones</h2></div></div>{runs.length ? <div className="run-list">{runs.map((run) => <article className="run-row" key={run.id}><div><strong>{run.policy_name}</strong><span>#{run.id} · {new Date(run.created_at).toLocaleString('es-PE')}</span><small>{run.summary}</small>{run.attempts.map((attempt) => <small key={attempt.id}>{attempt.device_name}: {statusLabels[attempt.status] || attempt.status}{attempt.error_message ? ` - ${attempt.error_message}` : ''}</small>)}</div><span className={`status ${run.status === 'success' ? 'success' : ''}`}>{statusLabels[run.status] || run.status}</span></article>)}</div> : <div className="empty-state"><History size={28} /><p>Aún no hay ejecuciones registradas.</p></div>}</div>
              </section>}
            </>
          )}
        </div>
      </main>
      {showDeviceForm && deviceOptions && <DeviceForm options={deviceOptions} saving={savingDevice} onCancel={() => setShowDeviceForm(false)} onSubmit={createDevice} />}
      {catalogForm && deviceOptions && <CatalogForm kind={catalogForm} options={deviceOptions} saving={savingDevice} onCancel={() => setCatalogForm(null)} onSubmit={(values) => saveCatalog(catalogForm, values)} />}
    </div>
  )
}

type CatalogRow = {
  id: number
  name: string
  type: string
  parent: string
  details: string
}

function CatalogTable({ kind, options, search }: {
  kind: CatalogKind
  options: DeviceOptions
  search: string
}) {
  const choiceLabel = (choices: Choice[], value: string | null | undefined) =>
    choices.find((choice) => choice.value === value)?.label || value || 'Sin clasificar'
  const rows: CatalogRow[] = kind === 'units'
    ? options.units.map((unit) => ({
      id: unit.id,
      name: unit.name,
      type: choiceLabel(options.unit_types, unit.unit_type),
      parent: unit.parent__name || 'Sin unidad superior',
      details: unit.code || 'Sin código',
    }))
    : kind === 'locations'
      ? options.locations.map((location) => ({
        id: location.id,
        name: location.name,
        type: choiceLabel(options.location_types, location.location_type),
        parent: location.unit__name || options.units.find((unit) => unit.id === location.unit_id)?.name || 'Sin unidad',
        details: location.parent__name || location.description || 'Sin detalle',
      }))
      : kind === 'vendors'
        ? options.vendors.map((vendor) => ({
          id: vendor.id,
          name: vendor.name,
          type: 'Fabricante',
          parent: `${options.models.filter((model) => model.vendor_id === vendor.id).length} modelos`,
          details: vendor.website || 'Sin sitio web',
        }))
        : options.models.map((model) => ({
          id: model.id,
          name: model.name,
          type: choiceLabel(options.device_types, model.device_type),
          parent: model.vendor__name || 'Fabricante no especificado',
          details: model.device_family || 'Sin familia',
        }))
  const filteredRows = rows.filter((row) =>
    `${row.name} ${row.type} ${row.parent} ${row.details}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  if (!filteredRows.length) {
    return <div className="empty-state"><Boxes size={30} /><h3>No hay registros para mostrar</h3><p>Agrega un registro o cambia el término de búsqueda.</p></div>
  }

  return (
    <div className="table-wrap catalog-table">
      <table>
        <thead><tr><th>Nombre</th><th>Tipo</th><th>Relación</th><th>Información</th></tr></thead>
        <tbody>{filteredRows.map((row) => <tr key={row.id}>
          <td><strong className="catalog-name">{row.name}</strong></td>
          <td>{row.type}</td>
          <td>{row.parent}</td>
          <td>{row.details}</td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}

function CatalogForm({ kind, options, saving, onCancel, onSubmit }: {
  kind: CatalogKind
  options: DeviceOptions
  saving: boolean
  onCancel: () => void
  onSubmit: (values: Record<string, string>) => Promise<void>
}) {
  const [values, setValues] = useState<Record<string, string>>({})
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
    void onSubmit({
      ...values,
      ...(values.unit ? { unit: String(Number(values.unit)) } : {}),
      ...(values.vendor ? { vendor: String(Number(values.vendor)) } : {}),
    })
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal catalog-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-form-title">
        <div className="modal-heading"><div><p className="eyebrow">Administrar inventario</p><h2 id="catalog-form-title">Registrar {title[kind]}</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        <form className="device-form" onSubmit={submit}>
          {kind === 'units' && <>
            <label>Nombre *<input required maxLength={150} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Código institucional<input maxLength={50} value={values.code || ''} onChange={(event) => update('code', event.target.value)} /></label>
            <label>Tipo de unidad<select value={values.unit_type || 'other'} onChange={(event) => update('unit_type', event.target.value)}>{options.unit_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          </>}
          {kind === 'locations' && <>
            <label>Unidad institucional *<select required value={values.unit || ''} onChange={(event) => update('unit', event.target.value)}><option value="">Selecciona una unidad</option>{options.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>
            <label>Nombre *<input required maxLength={150} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Tipo de ubicación<select value={values.location_type || 'other'} onChange={(event) => update('location_type', event.target.value)}>{options.location_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
            <label className="wide-field">Descripción<textarea rows={3} value={values.description || ''} onChange={(event) => update('description', event.target.value)} /></label>
          </>}
          {kind === 'vendors' && <>
            <label>Nombre *<input required maxLength={100} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Sitio web<input type="url" value={values.website || ''} onChange={(event) => update('website', event.target.value)} /></label>
          </>}
          {kind === 'models' && <>
            <label>Fabricante *<select required value={values.vendor || ''} onChange={(event) => update('vendor', event.target.value)}><option value="">Selecciona un fabricante</option>{options.vendors.map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}</select></label>
            <label>Nombre del modelo *<input required maxLength={120} value={values.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
            <label>Familia<input maxLength={120} value={values.device_family || ''} onChange={(event) => update('device_family', event.target.value)} /></label>
            <label>Tipo de dispositivo<select value={values.device_type || 'other'} onChange={(event) => update('device_type', event.target.value)}>{options.device_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
            <label className="wide-field">Notas<textarea rows={3} value={values.notes || ''} onChange={(event) => update('notes', event.target.value)} /></label>
          </>}
          {kind === 'locations' && !options.units.length && <p className="form-notice wide-field">Registra primero una unidad institucional.</p>}
          {kind === 'models' && !options.vendors.length && <p className="form-notice wide-field">Registra primero un fabricante.</p>}
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || (kind === 'locations' && !options.units.length) || (kind === 'models' && !options.vendors.length)}>{saving ? 'Guardando...' : 'Guardar'}</button></div>
        </form>
      </section>
    </div>
  )
}

function DeviceForm({ options, saving, onCancel, onSubmit }: {
  options: DeviceOptions
  saving: boolean
  onCancel: () => void
  onSubmit: (values: DeviceFormValues) => Promise<void>
}) {
  const [values, setValues] = useState<DeviceFormValues>({
    name: '',
    hostname: '',
    management_ip: '',
    serial_number: '',
    asset_code: '',
    unit: '',
    location: '',
    vendor: '',
    model: '',
    device_type: 'other',
    status: 'unknown',
    criticality: 'medium',
    description: '',
    is_demo: false,
  })
  const availableLocations = options.locations.filter((location) => !values.unit || location.unit_id === Number(values.unit))
  const availableModels = options.models.filter((model) => !values.vendor || model.vendor_id === Number(values.vendor))

  function update<K extends keyof DeviceFormValues>(key: K, value: DeviceFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void onSubmit(values)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="device-modal" role="dialog" aria-modal="true" aria-labelledby="device-form-title">
        <div className="modal-heading"><div><p className="eyebrow">Inventario</p><h2 id="device-form-title">Agregar dispositivo</h2></div><button className="icon-button" onClick={onCancel} aria-label="Cerrar formulario">×</button></div>
        {!options.units.length && <div className="form-notice">No hay unidades activas. Crea una unidad primero desde el administrador de Django.</div>}
        <form className="device-form" onSubmit={submit}>
          <label>Nombre *<input required maxLength={150} value={values.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label>Hostname<input maxLength={150} value={values.hostname} onChange={(event) => update('hostname', event.target.value)} /></label>
          <label>IP de administración<input type="text" value={values.management_ip} onChange={(event) => update('management_ip', event.target.value)} placeholder="IPv4 o IPv6" /></label>
          <label>Unidad institucional *<select required value={values.unit} onChange={(event) => setValues((current) => ({ ...current, unit: event.target.value, location: '' }))}><option value="">Selecciona una unidad</option>{options.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>
          <label>Ubicación<select value={values.location} onChange={(event) => update('location', event.target.value)}><option value="">Sin ubicación</option>{availableLocations.map((location) => <option value={location.id} key={location.id}>{location.name}</option>)}</select></label>
          <label>Fabricante<select value={values.vendor} onChange={(event) => setValues((current) => ({ ...current, vendor: event.target.value, model: '' }))}><option value="">Sin fabricante</option>{options.vendors.map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}</select></label>
          <label>Modelo<select value={values.model} onChange={(event) => { const model = options.models.find((item) => item.id === Number(event.target.value)); setValues((current) => ({ ...current, model: event.target.value, ...(model ? { device_type: model.device_type } : {}) })) }}><option value="">Sin modelo</option>{availableModels.map((model) => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label>
          <label>Tipo<select value={values.device_type} onChange={(event) => update('device_type', event.target.value)}>{options.device_types.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Estado<select value={values.status} onChange={(event) => update('status', event.target.value)}>{options.statuses.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Criticidad<select value={values.criticality} onChange={(event) => update('criticality', event.target.value)}>{options.criticalities.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select></label>
          <label>Número de serie<input maxLength={120} value={values.serial_number} onChange={(event) => update('serial_number', event.target.value)} /></label>
          <label>Código patrimonial<input maxLength={80} value={values.asset_code} onChange={(event) => update('asset_code', event.target.value)} /></label>
          <label className="wide-field">Descripción<textarea rows={3} value={values.description} onChange={(event) => update('description', event.target.value)} /></label>
          <label className="demo-check"><input type="checkbox" checked={values.is_demo} onChange={(event) => update('is_demo', event.target.checked)} />Registro de demostración</label>
          <div className="form-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button type="submit" className="primary-button" disabled={saving || !options.units.length}>{saving ? 'Guardando...' : 'Guardar dispositivo'}</button></div>
        </form>
      </section>
    </div>
  )
}

function DeviceTable({ devices }: { devices: InventoryDevice[] }) {
  if (!devices.length) return <div className="empty-state"><Boxes size={30} /><h3>No se encontraron dispositivos</h3><p>Verifica el inventario o cambia el término de búsqueda.</p></div>
  return (
    <div className="table-wrap"><table><thead><tr><th>Dispositivo</th><th>Ubicación</th><th>Fabricante / modelo</th><th>Dirección</th><th>Estado</th><th>Tipo</th></tr></thead><tbody>{devices.map((device) => <tr key={device.id}><td><div className="device-name"><div className="device-icon"><Network size={17} /></div><div><strong>{device.name}</strong><span>{device.hostname || 'Sin hostname'}</span></div></div></td><td>{device.location__name || device.unit__name}</td><td><div className="table-entity"><strong>{device.vendor__name || 'Sin fabricante'}</strong><span>{device.model__name || 'Sin modelo'}</span></div></td><td><code>{device.management_ip || 'Sin asignar'}</code></td><td><span className={`status ${device.status === 'active' ? 'success' : ''}`}>{statusLabels[device.status] || device.status}</span></td><td>{device.is_demo ? 'Demostración' : 'Inventariado'}</td></tr>)}</tbody></table></div>
  )
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authError, setAuthError] = useState('')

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
    ? <AppShell user={user} onLogout={() => setUser(null)} />
    : <Login initialError={authError} onLogin={setUser} />
}
