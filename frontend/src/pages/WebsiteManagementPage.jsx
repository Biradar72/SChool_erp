import React, { useEffect, useState } from 'react'
import { Globe, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { api } from '../api.js'
import PublicWebsite from './PublicWebsite.jsx'

const TITLES = {
  'web-dashboard': 'Website Dashboard',
  'web-banners': 'Banner Management',
  'web-info': 'School Information & About',
  'web-announcements': 'Public Announcements',
  'web-enquiries': 'Admission Enquiries',
  'web-gallery': 'School Gallery',
  'web-contact': 'Contact & SEO Settings',
  'web-preview': 'Website Preview',
}

export default function WebsiteManagementPage({ view = 'web-dashboard', onNavigate }) {
  const [settings, setSettings] = useState({})
  const [banners, setBanners] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [gallery, setGallery] = useState([])
  const [enquiries, setEnquiries] = useState([])

  const [bannerForm, setBannerForm] = useState({ title: '', subtitle: '', cta_text: 'Apply for Admission', image_url: '' })
  const [annForm, setAnnForm] = useState({ title: '', body: '', category: 'Admissions', is_public: true })
  const [galForm, setGalForm] = useState({ title: '', album: 'Campus Life', image_url: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  function loadAll() {
    api('/api/website/settings').then((d) => setSettings(d.settings || {})).catch(() => {})
    api('/api/website/banners').then((d) => setBanners(d.banners || [])).catch(() => {})
    api('/api/website/announcements').then((d) => setAnnouncements(d.announcements || [])).catch(() => {})
    api('/api/website/gallery').then((d) => setGallery(d.gallery || [])).catch(() => {})
    api('/api/website/enquiries').then((d) => setEnquiries(d.enquiries || [])).catch(() => {})
  }

  useEffect(loadAll, [view])

  async function saveSettings(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/website/settings', { method: 'PUT', body: JSON.stringify({ settings }) })
      setMsg('Website settings saved! Public website updated immediately.')
    } catch (e2) { setErr(e2.message) }
  }

  async function addBanner(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/website/banners', { method: 'POST', body: JSON.stringify(bannerForm) })
      setMsg('Banner added.'); setBannerForm({ title: '', subtitle: '', cta_text: 'Apply for Admission', image_url: '' }); loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function addAnnouncement(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/website/announcements', { method: 'POST', body: JSON.stringify(annForm) })
      setMsg('Announcement published.'); setAnnForm({ title: '', body: '', category: 'Admissions', is_public: true }); loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function addGallery(e) {
    e.preventDefault(); setMsg(''); setErr('')
    try {
      await api('/api/website/gallery', { method: 'POST', body: JSON.stringify(galForm) })
      setMsg('Gallery item added.'); setGalForm({ title: '', album: 'Campus Life', image_url: '' }); loadAll()
    } catch (e2) { setErr(e2.message) }
  }

  async function updateEnquiryStatus(id, status) {
    await api(`/api/website/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
    setMsg(`Enquiry status updated to ${status}.`)
    loadAll()
  }

  if (view === 'web-preview') {
    return (
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="page-header"><h1>Live Website Preview</h1></div>
        <div style={{ borderRadius: 16, overflow: 'hidden', border: '2px solid #702C32' }}>
          <PublicWebsite previewMode={true} />
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Globe size={24} /> {TITLES[view] || 'Website Management'}</h1>
          <div className="muted">Control the public school website, admission status, rotating banners, announcements &amp; enquiries — no code changes needed.</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={loadAll}><RefreshCw size={14} /> Refresh</button>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {view === 'web-dashboard' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <Kpi label="Admission Status" value={settings.admission_status || 'Open'} color={settings.admission_status === 'Closed' ? '#b71c1c' : '#1b5e20'} />
            <Kpi label="Active Banners" value={banners.length} color="#1d4ed8" />
            <Kpi label="Public Announcements" value={announcements.length} color="#702C32" />
            <Kpi label="Admission Enquiries" value={enquiries.length} color="#8a6d00" />
            <Kpi label="Gallery Photos" value={gallery.length} />
          </div>
          <div className="card">
            <div className="row-gap" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate?.('web-banners')}>Manage Banners</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('web-enquiries')}>View Enquiries</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('web-announcements')}>Post Announcement</button>
              <button type="button" className="btn btn-sm" onClick={() => onNavigate?.('web-preview')}>Preview Public Site</button>
            </div>
          </div>
        </div>
      )}

      {view === 'web-banners' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Add Rotating Hero Banner</h3>
            <form onSubmit={addBanner} className="form-row">
              <input placeholder="Banner Title *" value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} required />
              <input placeholder="Subtitle / Slogan" value={bannerForm.subtitle} onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })} />
              <input placeholder="Button Text" value={bannerForm.cta_text} onChange={(e) => setBannerForm({ ...bannerForm, cta_text: e.target.value })} />
              <input placeholder="Image URL (optional)" value={bannerForm.image_url} onChange={(e) => setBannerForm({ ...bannerForm, image_url: e.target.value })} />
              <button className="btn btn-primary btn-sm"><Plus size={13} /> Add Banner</button>
            </form>
          </div>
          <div className="card">
            <table><thead><tr><th>Title</th><th>Subtitle</th><th>CTA</th><th>Action</th></tr></thead>
              <tbody>{banners.map((b) => (
                <tr key={b.id}><td><strong>{b.title}</strong></td><td>{b.subtitle}</td><td>{b.cta_text}</td>
                  <td><button type="button" className="btn btn-danger btn-sm" onClick={async () => { await api(`/api/website/banners/${b.id}`, { method: 'DELETE' }); loadAll() }}><Trash2 size={12} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {['web-info', 'web-contact'].includes(view) && (
        <div className="card">
          <form onSubmit={saveSettings} style={{ display: 'grid', gap: 12, maxWidth: 640 }}>
            <label><span className="muted" style={{ fontSize: 12 }}>School Name</span><input style={{ width: '100%' }} value={settings.school_name || ''} onChange={(e) => setSettings({ ...settings, school_name: e.target.value })} /></label>
            <label><span className="muted" style={{ fontSize: 12 }}>Slogan</span><input style={{ width: '100%' }} value={settings.slogan || ''} onChange={(e) => setSettings({ ...settings, slogan: e.target.value })} /></label>
            <div className="form-row">
              <label><span className="muted" style={{ fontSize: 12 }}>Admission Status</span>
                <select value={settings.admission_status || 'Open'} onChange={(e) => setSettings({ ...settings, admission_status: e.target.value })}>
                  <option value="Open">Open</option><option value="Closed">Closed</option>
                </select>
              </label>
              <label><span className="muted" style={{ fontSize: 12 }}>Academic Year</span><input value={settings.academic_year || ''} onChange={(e) => setSettings({ ...settings, academic_year: e.target.value })} /></label>
            </div>
            {view === 'web-info' ? (
              <>
                <label><span className="muted" style={{ fontSize: 12 }}>About School</span><textarea rows={3} style={{ width: '100%' }} value={settings.about_text || ''} onChange={(e) => setSettings({ ...settings, about_text: e.target.value })} /></label>
                <label><span className="muted" style={{ fontSize: 12 }}>Principal&apos;s Message</span><textarea rows={3} style={{ width: '100%' }} value={settings.principal_message || ''} onChange={(e) => setSettings({ ...settings, principal_message: e.target.value })} /></label>
              </>
            ) : (
              <>
                <label><span className="muted" style={{ fontSize: 12 }}>Address</span><input style={{ width: '100%' }} value={settings.address || ''} onChange={(e) => setSettings({ ...settings, address: e.target.value })} /></label>
                <label><span className="muted" style={{ fontSize: 12 }}>Phone</span><input style={{ width: '100%' }} value={settings.phone || ''} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} /></label>
                <label><span className="muted" style={{ fontSize: 12 }}>Email</span><input style={{ width: '100%' }} value={settings.email || ''} onChange={(e) => setSettings({ ...settings, email: e.target.value })} /></label>
                <label><span className="muted" style={{ fontSize: 12 }}>SEO Title</span><input style={{ width: '100%' }} value={settings.seo_title || ''} onChange={(e) => setSettings({ ...settings, seo_title: e.target.value })} /></label>
              </>
            )}
            <button className="btn btn-primary btn-sm" style={{ width: 'fit-content' }}>Save &amp; Update Live Site</button>
          </form>
        </div>
      )}

      {view === 'web-announcements' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Post Public Announcement</h3>
            <form onSubmit={addAnnouncement} className="form-row">
              <input placeholder="Announcement Title *" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} required />
              <input placeholder="Details" value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} />
              <select value={annForm.category} onChange={(e) => setAnnForm({ ...annForm, category: e.target.value })}>
                <option>Admissions</option><option>Events</option><option>Holidays</option><option>Examinations</option><option>Activities</option>
              </select>
              <button className="btn btn-primary btn-sm"><Plus size={13} /> Publish</button>
            </form>
          </div>
          <div className="card">
            <table><thead><tr><th>Title</th><th>Category</th><th>Details</th><th>Action</th></tr></thead>
              <tbody>{announcements.map((a) => (
                <tr key={a.id}><td><strong>{a.title}</strong></td><td>{a.category}</td><td>{a.body}</td>
                  <td><button type="button" className="btn btn-danger btn-sm" onClick={async () => { await api(`/api/website/announcements/${a.id}`, { method: 'DELETE' }); loadAll() }}><Trash2 size={12} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'web-gallery' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Add Gallery Item</h3>
            <form onSubmit={addGallery} className="form-row">
              <input placeholder="Photo Title *" value={galForm.title} onChange={(e) => setGalForm({ ...galForm, title: e.target.value })} required />
              <input placeholder="Album (e.g. Sports Day)" value={galForm.album} onChange={(e) => setGalForm({ ...galForm, album: e.target.value })} />
              <input placeholder="Image URL" value={galForm.image_url} onChange={(e) => setGalForm({ ...galForm, image_url: e.target.value })} />
              <button className="btn btn-primary btn-sm"><Plus size={13} /> Add Photo</button>
            </form>
          </div>
          <div className="card">
            <table><thead><tr><th>Title</th><th>Album</th><th>URL</th><th>Action</th></tr></thead>
              <tbody>{gallery.map((g) => (
                <tr key={g.id}><td><strong>{g.title}</strong></td><td>{g.album}</td><td style={{ fontSize: 11 }}>{g.image_url || '—'}</td>
                  <td><button type="button" className="btn btn-danger btn-sm" onClick={async () => { await api(`/api/website/gallery/${g.id}`, { method: 'DELETE' }); loadAll() }}><Trash2 size={12} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'web-enquiries' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Public Admission Enquiries ({enquiries.length})</h3>
          <table>
            <thead><tr><th>Ref No</th><th>Student / Std</th><th>Parent / Phone</th><th>Message</th><th>Status</th></tr></thead>
            <tbody>
              {enquiries.map((e) => (
                <tr key={e.id}>
                  <td><strong>{e.ref_no}</strong></td>
                  <td><strong>{e.student_name}</strong><div className="muted" style={{ fontSize: 11 }}>{e.standard_label}</div></td>
                  <td style={{ fontSize: 12 }}>{e.parent_name}<div className="muted">{e.phone}</div></td>
                  <td style={{ fontSize: 12 }}>{e.message || '—'}</td>
                  <td>
                    <select value={e.status} onChange={(ev) => updateEnquiryStatus(e.id, ev.target.value)}>
                      <option>New</option><option>Contacted</option><option>Interested</option>
                      <option>Application Submitted</option><option>Approved</option><option>Rejected</option>
                    </select>
                  </td>
                </tr>
              ))}
              {enquiries.length === 0 && <tr><td colSpan={5} className="muted">No admission enquiries received yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, color = '#60402F' }) {
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 24, fontWeight: 800, color }}>{value}</div>
      <div className="muted" style={{ fontSize: 11.5 }}>{label}</div>
    </div>
  )
}
