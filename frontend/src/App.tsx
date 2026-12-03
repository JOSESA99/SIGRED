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

const statusLabels: Record<string, string> = {
  active: 'Activo',
  planned: 'Planificado',
  maintenance: 'Mantenimiento',
  retired: 'Retirado',
  unknown: 'Desconocido',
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
  if (!response.ok) throw new Error(data.detail || 'No se pudo completar la operación.')
  return data as T
}

function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api('/api/csrf/').catch(() => undefined)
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
          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </section>
    </main>
  )
}

function AppShell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [section, setSection] = useState<'overview' | 'inventory' | 'backups'>('overview')
  const [search, setSearch] = useState('')
  const [devices, setDevices] = useState<InventoryDevice[]>([])
  const [policies, setPolicies] = useState<Policy[]>([])
  const [totals, setTotals] = useState({ total: 0, active: 0, demo: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [inventory, policyData] = await Promise.all([
          api<{ totals: typeof totals; devices: InventoryDevice[] }>('/api/inventory/summary/'),
          api<{ policies: Policy[] }>('/api/backups/policies/'),
        ])
        if (!cancelled) {
          setTotals(inventory.totals)
          setDevices(inventory.devices)
          setPolicies(policyData.policies)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudieron cargar los datos.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const visibleDevices = devices.filter((device) =>
    `${device.name} ${device.hostname} ${device.management_ip ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  async function logout() {
    try { await api('/api/auth/logout/', { method: 'POST' }) } catch { /* Retain UI fallback */ }
    onLogout()
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark small"><Network size={20} /></div><div><strong>SIGRED</strong><span>OTI UNSM</span></div></div>
        <nav>
          <button className={section === 'overview' ? 'active' : ''} onClick={() => setSection('overview')}><LayoutDashboard size={19} />Resumen</button>
          <button className={section === 'inventory' ? 'active' : ''} onClick={() => setSection('inventory')}><Boxes size={19} />Inventario</button>
          <button className={section === 'backups' ? 'active' : ''} onClick={() => setSection('backups')}><History size={19} />Respaldos</button>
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
          <div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar dispositivo..." /></div>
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
                  <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Inventario</p><h2>Dispositivos recientes</h2></div><button onClick={() => setSection('inventory')}>Ver todos <ChevronRight size={16} /></button></div><DeviceTable devices={visibleDevices.slice(0, 6)} /></section>
                </>
              )}
              {section === 'inventory' && <section className="panel full-panel"><div className="panel-heading"><div><p className="eyebrow">Inventario compartido</p><h1>Dispositivos</h1></div></div><DeviceTable devices={visibleDevices} /></section>}
              {section === 'backups' && <section className="panel full-panel"><div className="panel-heading"><div><p className="eyebrow">Respaldos</p><h1>Políticas de respaldo</h1></div></div><div className="policy-grid">{policies.map((policy) => <article className="policy-card" key={policy.id}><div className="policy-title"><h3>{policy.name}</h3><span className={policy.is_active ? 'status success' : 'status'}>{policy.is_active ? 'Activa' : 'Inactiva'}</span></div><p>{policy.description || 'Sin descripción'}</p><div className="policy-meta"><span>{policy.assignment_count} dispositivos</span><span>{policy.run_count} ejecuciones</span></div></article>)}</div></section>}
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function DeviceTable({ devices }: { devices: InventoryDevice[] }) {
  if (!devices.length) return <div className="empty-state"><Boxes size={30} /><h3>No se encontraron dispositivos</h3><p>Verifica el inventario o cambia el término de búsqueda.</p></div>
  return (
    <div className="table-wrap"><table><thead><tr><th>Dispositivo</th><th>Ubicación</th><th>Dirección</th><th>Estado</th><th>Tipo</th></tr></thead><tbody>{devices.map((device) => <tr key={device.id}><td><div className="device-name"><div className="device-icon"><Network size={17} /></div><div><strong>{device.name}</strong><span>{device.hostname || 'Sin hostname'}</span></div></div></td><td>{device.location__name || device.unit__name}</td><td><code>{device.management_ip || 'Sin asignar'}</code></td><td><span className={`status ${device.status === 'active' ? 'success' : ''}`}>{statusLabels[device.status] || device.status}</span></td><td>{device.is_demo ? 'Demostración' : 'Inventariado'}</td></tr>)}</tbody></table></div>
  )
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    api<User>('/api/auth/me/')
      .then(setUser)
      .catch(() => setUser(null))
  }, [])

  return user ? <AppShell user={user} onLogout={() => setUser(null)} /> : <Login onLogin={setUser} />
}
