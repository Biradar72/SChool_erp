import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  GraduationCap,
  LogIn,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Sparkles,
  Trophy,
} from 'lucide-react'

export default function PublicWebsite({ onOpenLogin, previewMode = false }) {
  const [data, setData] = useState({ settings: {}, banners: [], announcements: [], gallery: [] })
  const [publicToppers, setPublicToppers] = useState({ enabled: false, toppers: [] })
  const [bannerIdx, setBannerIdx] = useState(0)
  const [enq, setEnq] = useState({ student_name: '', parent_name: '', phone: '', email: '', standard_label: 'Standard 1', message: '' })
  const [enqDone, setEnqDone] = useState('')
  const [enqErr, setEnqErr] = useState('')

  useEffect(() => {
    fetch('/api/website/public')
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
    fetch('/api/toppers/public')
      .then((r) => r.json())
      .then(setPublicToppers)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if ((data.banners || []).length <= 1) return
    const t = setInterval(() => setBannerIdx((i) => (i + 1) % data.banners.length), 5000)
    return () => clearInterval(t)
  }, [data.banners?.length])

  async function submitEnquiry(e) {
    e.preventDefault(); setEnqDone(''); setEnqErr('')
    try {
      const r = await fetch('/api/website/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(enq),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || 'Could not submit enquiry.')
      setEnqDone(d.message)
      setEnq({ student_name: '', parent_name: '', phone: '', email: '', standard_label: 'Standard 1', message: '' })
    } catch (err) {
      setEnqErr(err.message)
    }
  }

  const s = data.settings || {}
  const activeBanner = data.banners?.[bannerIdx] || {
    title: 'Welcome to Our School',
    subtitle: s.slogan || 'Learn Today. Lead Tomorrow.',
    cta_text: 'Apply for Admission',
  }
  const admissionsOpen = s.admission_status !== 'Closed'

  return (
    <div style={{ minHeight: '100vh', background: '#FFF8F0', color: '#60402F', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* Top Navbar */}
      <header style={{ background: '#702C32', color: '#FFFFFF', padding: '12px 24px', position: 'sticky', top: 0, zIndex: 20 }}>
        <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(255,255,255,0.16)', display: 'grid', placeItems: 'center' }}>
              <GraduationCap size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{s.school_name || 'B.T. Shahani Navin Hind English Primary School'}</div>
              <div style={{ fontSize: 11, opacity: 0.85 }}>{s.standards_offered || 'Co-educational English-Medium Primary School (Classes 1–7)'}</div>
            </div>
            <span style={{
              marginLeft: 8, padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
              background: admissionsOpen ? '#d8f3dc' : '#fde2e4',
              color: admissionsOpen ? '#1b5e20' : '#b71c1c',
            }}>
              Admissions {admissionsOpen ? `Open ${s.academic_year || ''}` : 'Closed'}
            </span>
          </div>

          <nav style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
            <a href="#home" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Home</a>
            <a href="#about" style={{ color: '#FFFFFF', textDecoration: 'none' }}>About</a>
            <a href="#academics" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Academics</a>
            <a href="#facilities" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Facilities</a>
            <a href="#gallery" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Gallery</a>
            <a href="#admissions" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Admissions</a>
            <a href="#contact" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Contact</a>
            {!previewMode && (
              <button
                type="button"
                onClick={onOpenLogin}
                style={{ background: '#FFF8F0', color: '#702C32', border: 'none', borderRadius: 8, padding: '7px 14px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <LogIn size={14} /> Portal Login
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Advertisement Banner */}
      <section id="home" style={{ background: 'linear-gradient(135deg, #702C32 0%, #9b454c 55%, #DDA6A0 100%)', color: '#FFFFFF', padding: '56px 24px' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 28, alignItems: 'center' }}>
          <div>
            <div style={{ display: 'inline-block', padding: '4px 12px', borderRadius: 99, background: 'rgba(255,255,255,0.2)', fontSize: 12, fontWeight: 600, marginBottom: 12 }}>
              {s.academic_year ? `Academic Year ${s.academic_year}` : 'Maharashtra State Board'} · {s.mediums_offered || 'Marathi · English · Semi-English'}
            </div>
            <h1 style={{ fontSize: 38, lineHeight: 1.15, margin: '0 0 12px', color: '#FFFFFF' }}>{activeBanner.title}</h1>
            <p style={{ fontSize: 17, opacity: 0.94, margin: '0 0 20px' }}>{activeBanner.subtitle}</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {admissionsOpen && (
                <a href="#admissions" style={{ background: '#FFF8F0', color: '#702C32', padding: '11px 20px', borderRadius: 10, fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {activeBanner.cta_text || 'Apply for Admission'} <ArrowRight size={16} />
                </a>
              )}
              <a href="#contact" style={{ border: '2px solid #FFFFFF', color: '#FFFFFF', padding: '9px 18px', borderRadius: 10, fontWeight: 700, textDecoration: 'none' }}>
                Contact: {s.phone || '+91 98765 43210'}
              </a>
            </div>
            {(data.banners || []).length > 1 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
                {data.banners.map((b, i) => (
                  <button key={b.id} type="button" onClick={() => setBannerIdx(i)} style={{ width: i === bannerIdx ? 28 : 10, height: 10, borderRadius: 99, border: 'none', background: i === bannerIdx ? '#FFF8F0' : 'rgba(255,255,255,0.45)', cursor: 'pointer' }} />
                ))}
              </div>
            )}
          </div>
          {activeBanner.image_url ? (
            <img src={activeBanner.image_url} alt={activeBanner.title} style={{ width: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 16, boxShadow: '0 12px 30px rgba(0,0,0,0.2)' }} />
          ) : (
            <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 16, padding: 28, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, textAlign: 'center' }}>
              <HighlightBox icon={BookOpen} label="Standards 1–12" />
              <HighlightBox icon={Sparkles} label="Smart AI Academy" />
              <HighlightBox icon={Trophy} label="Sports & Activities" />
              <HighlightBox icon={Award} label="Holistic Values" />
            </div>
          )}
        </div>
      </section>

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '32px 24px', display: 'grid', gap: 36 }}>
        {/* Public Announcements */}
        <section>
          <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8, color: '#60402F' }}>
            <Megaphone size={22} color="#702C32" /> Latest School Announcements
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            {(data.announcements || []).map((a) => (
              <div key={a.id} style={{ background: '#FFFFFF', borderRadius: 12, padding: 16, border: '1px solid rgba(112,44,50,0.12)' }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#fde2e4', color: '#702C32' }}>{a.category}</span>
                <h3 style={{ margin: '8px 0 4px', fontSize: 15 }}>{a.title}</h3>
                <div style={{ fontSize: 13, color: '#7C5C4B' }}>{a.body}</div>
              </div>
            ))}
          </div>
        </section>

        {/* About & Principal's Message */}
        <section id="about" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          <div style={{ background: '#FFFFFF', borderRadius: 14, padding: 22, border: '1px solid rgba(112,44,50,0.12)' }}>
            <h2 style={{ marginTop: 0 }}>About Our School</h2>
            <p style={{ lineHeight: 1.6 }}>{s.about_text}</p>
          </div>
          <div style={{ background: '#FFFFFF', borderRadius: 14, padding: 22, border: '1px solid rgba(112,44,50,0.12)', borderLeft: '4px solid #702C32' }}>
            <h2 style={{ marginTop: 0 }}>Principal&apos;s Message</h2>
            <p style={{ lineHeight: 1.6 }}>{s.principal_message}</p>
          </div>
        </section>

        {/* Academics & Facilities */}
        <section id="academics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          <FeatureCard icon={BookOpen} title="Quality Education" desc="Maharashtra State Board curriculum across Marathi, English & Semi-English mediums (Standards 1–12)." />
          <FeatureCard icon={Sparkles} title="Smart AI Learning" desc="Voice-based AI Teachers, Abacus, Vedic Maths, Brain Gym, GK Academy & safe textbook learning." />
          <FeatureCard icon={Trophy} title="Sports & Activities" desc="Annual sports meets, cultural celebrations, science exhibitions & value education." />
          <FeatureCard id="facilities" icon={Building2} title="Modern Facilities" desc="Classrooms, library, science & computer labs, playground and safe school transport." />
        </section>

        {/* Gallery */}
        <section id="gallery">
          <h2 style={{ marginTop: 0 }}>School Gallery</h2>
          {(data.gallery || []).length === 0 ? (
            <div style={{ background: '#FFFFFF', padding: 20, borderRadius: 12, color: '#7C5C4B' }}>Gallery photographs can be added by Root Admin in Website Management.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              {data.gallery.map((g) => (
                <div key={g.id} style={{ background: '#FFFFFF', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(112,44,50,0.12)' }}>
                  {g.image_url && <img src={g.image_url} alt={g.title} style={{ width: '100%', height: 150, objectFit: 'cover' }} />}
                  <div style={{ padding: 10 }}><strong>{g.title}</strong><div style={{ fontSize: 11, color: '#7C5C4B' }}>{g.album}</div></div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Our School Achievers — ONLY rendered when Root Admin enables & publishes consented records! */}
        {publicToppers.enabled && (publicToppers.toppers || []).length > 0 && (
          <section id="achievers">
            <h2 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8, color: '#60402F' }}>
              <Trophy size={22} color="#702C32" /> Our School Achievers
            </h2>
            <p style={{ marginTop: -8, fontSize: 13.5, color: '#7C5C4B' }}>Celebrating hard work, dedication and achievement</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              {publicToppers.toppers.map((t) => (
                <div key={t.id} style={{ background: '#FFFFFF', borderRadius: 14, padding: 18, textAlign: 'center', border: '1px solid rgba(112,44,50,0.16)', borderTop: '4px solid #702C32' }}>
                  {t.photo_url && <img src={t.photo_url} alt={t.student_name} style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', marginBottom: 8 }} />}
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#702C32' }}>Rank #{t.rank_no} · {t.category}</div>
                  <h3 style={{ margin: '6px 0 2px' }}>{t.student_name}</h3>
                  {t.class_label && <div style={{ fontSize: 12, color: '#7C5C4B' }}>{t.class_label}</div>}
                  {t.percentage !== null && <div style={{ fontWeight: 700, color: '#1b5e20', marginTop: 4 }}>{t.percentage}%</div>}
                  {t.description && <div style={{ fontSize: 12, marginTop: 6, color: '#60402F' }}>{t.description}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Admissions Enquiry */}
        <section id="admissions" style={{ background: '#FFFFFF', borderRadius: 16, padding: 26, border: '2px solid #702C32' }}>
          <h2 style={{ marginTop: 0 }}>Admissions Enquiry ({admissionsOpen ? `Open ${s.academic_year || ''}` : 'Currently Closed'})</h2>
          {enqDone && <div style={{ background: '#d8f3dc', color: '#1b5e20', padding: 12, borderRadius: 10, marginBottom: 14, fontWeight: 600 }}>{enqDone}</div>}
          {enqErr && <div style={{ background: '#fde2e4', color: '#b71c1c', padding: 12, borderRadius: 10, marginBottom: 14 }}>{enqErr}</div>}
          <form onSubmit={submitEnquiry} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <input placeholder="Student Name *" value={enq.student_name} onChange={(e) => setEnq({ ...enq, student_name: e.target.value })} required />
            <input placeholder="Parent / Guardian Name *" value={enq.parent_name} onChange={(e) => setEnq({ ...enq, parent_name: e.target.value })} required />
            <input placeholder="Phone Number *" value={enq.phone} onChange={(e) => setEnq({ ...enq, phone: e.target.value })} required />
            <input type="email" placeholder="Email (optional)" value={enq.email} onChange={(e) => setEnq({ ...enq, email: e.target.value })} />
            <select value={enq.standard_label} onChange={(e) => setEnq({ ...enq, standard_label: e.target.value })}>
              {Array.from({ length: 12 }, (_, i) => `Standard ${i + 1}`).map((st) => <option key={st}>{st}</option>)}
            </select>
            <input placeholder="Message (optional)" value={enq.message} onChange={(e) => setEnq({ ...enq, message: e.target.value })} />
            <button type="submit" disabled={!admissionsOpen} style={{ background: '#702C32', color: '#FFFFFF', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 700, cursor: admissionsOpen ? 'pointer' : 'not-allowed' }}>
              {admissionsOpen ? 'Enquire Now →' : 'Admissions Closed'}
            </button>
          </form>
        </section>

        {/* Contact */}
        <section id="contact" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 18, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <MapPin size={20} color="#702C32" /><div><strong>Address</strong><div style={{ fontSize: 13 }}>{s.address}</div></div>
          </div>
          <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 18, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Phone size={20} color="#702C32" /><div><strong>Phone</strong><div style={{ fontSize: 13 }}>{s.phone}</div></div>
          </div>
          <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 18, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Mail size={20} color="#702C32" /><div><strong>Email</strong><div style={{ fontSize: 13 }}>{s.email}</div></div>
          </div>
        </section>
      </main>

      <footer style={{ background: '#702C32', color: '#FFFFFF', padding: '20px 24px', marginTop: 24 }}>
        <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontSize: 13 }}>
          <div>© {new Date().getFullYear()} {s.school_name || 'B.T. Shahani Navin Hind English Primary School'}. All rights reserved.</div>
          <div style={{ display: 'flex', gap: 16 }}>
            <a href="#about" style={{ color: '#FFFFFF', textDecoration: 'none' }}>About</a>
            <a href="#admissions" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Admissions</a>
            <a href="#contact" style={{ color: '#FFFFFF', textDecoration: 'none' }}>Contact</a>
            {!previewMode && (
              <button type="button" onClick={onOpenLogin} style={{ background: 'transparent', border: 'none', color: '#FFF8F0', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
                Portal Login
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}

function HighlightBox({ icon: Icon, label }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.16)', padding: 18, borderRadius: 12 }}>
      <Icon size={26} />
      <div style={{ marginTop: 8, fontWeight: 700, fontSize: 13 }}>{label}</div>
    </div>
  )
}

function FeatureCard({ id, icon: Icon, title, desc }) {
  return (
    <div id={id} style={{ background: '#FFFFFF', borderRadius: 14, padding: 20, border: '1px solid rgba(112,44,50,0.12)' }}>
      <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(112,44,50,0.1)', color: '#702C32', display: 'grid', placeItems: 'center', marginBottom: 10 }}>
        <Icon size={21} />
      </div>
      <h3 style={{ margin: '0 0 6px' }}>{title}</h3>
      <p style={{ margin: 0, fontSize: 13.5, color: '#7C5C4B', lineHeight: 1.5 }}>{desc}</p>
    </div>
  )
}
