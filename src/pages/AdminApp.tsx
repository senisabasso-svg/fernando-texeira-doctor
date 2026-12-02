import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  adminMe,
  adminUpdateAssetUrl,
  adminUploadAsset,
  fetchAssets,
  hasApiUrl,
  type SiteAsset,
} from '../lib/api'
import { getAdminToken, setAdminToken } from './AdminLogin'

export function AdminApp() {
  const navigate = useNavigate()
  const token = getAdminToken()
  const [ready, setReady] = useState(false)
  const [authed, setAuthed] = useState(false)
  const [email, setEmail] = useState('')
  const [assets, setAssets] = useState<SiteAsset[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({})
  const [savedKey, setSavedKey] = useState<string | null>(null)

  useEffect(() => {
    if (!token || !hasApiUrl()) {
      setReady(true)
      setAuthed(false)
      return
    }
    adminMe(token)
      .then((me) => {
        setEmail(me.email)
        setAuthed(true)
      })
      .catch(() => {
        setAdminToken(null)
        setAuthed(false)
      })
      .finally(() => setReady(true))
  }, [token])

  useEffect(() => {
    if (!authed || !token) return
    fetchAssets()
      .then((list) => {
        setAssets(list)
        setUrlDrafts(Object.fromEntries(list.map((a) => [a.key, a.url])))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Error al cargar imágenes'))
  }, [authed, token])

  if (!ready) {
    return (
      <main className="admin-shell">
        <div className="admin-loading">Cargando panel…</div>
      </main>
    )
  }

  if (!authed || !token) {
    return <Navigate to="/admin/login" replace />
  }

  async function saveUrl(key: string) {
    setBusyKey(key)
    setError(null)
    try {
      const { asset } = await adminUpdateAssetUrl(token!, key, urlDrafts[key])
      setAssets((prev) => prev.map((a) => (a.key === key ? asset : a)))
      setSavedKey(key)
      setTimeout(() => setSavedKey(null), 1600)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusyKey(null)
    }
  }

  async function onUpload(key: string, file: File | undefined) {
    if (!file) return
    setBusyKey(key)
    setError(null)
    try {
      const { asset } = await adminUploadAsset(token!, key, file)
      setAssets((prev) => prev.map((a) => (a.key === key ? asset : a)))
      setUrlDrafts((prev) => ({ ...prev, [key]: asset.url }))
      setSavedKey(key)
      setTimeout(() => setSavedKey(null), 1600)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir')
    } finally {
      setBusyKey(null)
    }
  }

  function logout() {
    setAdminToken(null)
    navigate('/admin/login')
  }

  return (
    <main className="admin-shell">
      <div className="admin-frame">
        <header className="admin-top">
          <div>
            <p className="admin-eyebrow">Consultorio · panel web</p>
            <h1>Administración</h1>
            <p className="admin-email">{email}</p>
          </div>
          <div className="admin-top-actions">
            <Link className="admin-link-btn" to="/web">
              Ver web
            </Link>
            <button type="button" className="admin-ghost-btn" onClick={logout}>
              Salir
            </button>
          </div>
        </header>

        <p className="admin-muted" style={{ marginBottom: '1rem' }}>
          El <strong>contexto del agente</strong> y el <strong>historial de chats</strong> se
          gestionan en el sistema interno → sección <strong>Agente</strong> (login admin).
        </p>

        {error && <p className="admin-error">{error}</p>}

        <section className="admin-section">
          <div className="admin-section-head">
            <h2>Medios del sitio</h2>
            <p>Actualizá URLs o subí archivos. Los cambios se reflejan en `/web`.</p>
          </div>
          <div className="admin-asset-grid">
            {assets.map((asset) => (
              <article key={asset.key} className="admin-asset">
                <div className="admin-asset-preview">
                  <img src={asset.url} alt={asset.label} />
                </div>
                <div className="admin-asset-body">
                  <div className="admin-asset-title-row">
                    <h3>{asset.label}</h3>
                    <code>{asset.key}</code>
                  </div>
                  <label className="admin-field">
                    <span>URL de la imagen</span>
                    <input
                      value={urlDrafts[asset.key] ?? ''}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({ ...prev, [asset.key]: e.target.value }))
                      }
                    />
                  </label>
                  <div className="admin-asset-actions">
                    <button
                      type="button"
                      className="admin-primary-btn"
                      disabled={busyKey === asset.key}
                      onClick={() => void saveUrl(asset.key)}
                    >
                      {busyKey === asset.key ? 'Guardando…' : 'Guardar URL'}
                    </button>
                    <label className="admin-upload">
                      Subir archivo
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busyKey === asset.key}
                        onChange={(e) => void onUpload(asset.key, e.target.files?.[0])}
                      />
                    </label>
                    {savedKey === asset.key && <span className="admin-saved">Guardado</span>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
