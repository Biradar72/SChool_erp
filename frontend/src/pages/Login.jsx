import React, { useEffect, useState } from 'react'
import { api } from '../api.js'

const DEMOS = [
  ['Root Admin', 'root@school.local', 'RootAdmin@123'],
  ['Sub Admin', 'admin@school.local', 'Admin@123'],
  ['Teacher', 'teacher@school.local', 'Teacher@123'],
  ['Parent (2 kids)', 'parent@school.local', 'Parent@123'],
]

export default function Login({ onLogin }) {
  const [inviteToken, setInviteToken] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('invite') || ''
    } catch {
      return ''
    }
  })
  const [inviteInfo, setInviteInfo] = useState(null)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [inviteDone, setInviteDone] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('root@school.local')
  const [password, setPassword] = useState('RootAdmin@123')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [twoFa, setTwoFa] = useState(null)
  const [otpCode, setOtpCode] = useState('')

  useEffect(() => {
    if (!inviteToken) return
    setInviteLoading(true)
    setInviteError('')
    api(`/api/auth/invite/${encodeURIComponent(inviteToken)}`)
      .then((d) => setInviteInfo(d.invitation))
      .catch((e) => setInviteError(e.message))
      .finally(() => setInviteLoading(false))
  }, [inviteToken])

  async function acceptInvite(e) {
    e.preventDefault()
    setInviteError('')
    if (newPassword.length < 8) {
      setInviteError('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setInviteError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const r = await api('/api/auth/invite/accept', {
        method: 'POST',
        body: JSON.stringify({ token: inviteToken, password: newPassword }),
      })
      setInviteDone(r.message || 'Password set! You can now sign in.')
      setEmail(r.email || inviteInfo?.email || '')
      setPassword('')
      setInviteToken('')
      setInviteInfo(null)
      window.history.replaceState({}, '', window.location.pathname)
    } catch (err) {
      setInviteError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const body = mode === 'login' ? { email, password } : { email, password, full_name: fullName, phone }
      const res = await api(endpoint, { method: 'POST', body: JSON.stringify(body) })
      if (res.requires_2fa) {
        setTwoFa(res)
        setOtpCode('')
        return
      }
      onLogin(res.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function verifyTwoFa(e) {
    e.preventDefault()
    if (!twoFa) return
    setError('')
    setBusy(true)
    try {
      const res = await api('/api/auth/login/verify-2fa', {
        method: 'POST',
        body: JSON.stringify({ challenge_token: twoFa.challenge_token, code: otpCode }),
      })
      onLogin(res.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (twoFa) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1 style={{ marginTop: 0, marginBottom: 4 }}>Two-Factor Verification</h1>
          <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
            {twoFa.message || 'Enter the 6-digit verification code to continue.'}
          </p>
          {twoFa.dev_otp_preview && (
            <div className="alert alert-ok" style={{ fontSize: 13 }}>
              Local simulation OTP: <strong>{twoFa.dev_otp_preview}</strong>
            </div>
          )}
          {error && <div className="alert alert-error">{error}</div>}
          <form onSubmit={verifyTwoFa}>
            <label className="muted">6-Digit Code</label>
            <input
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              required
              style={{ marginBottom: 14, letterSpacing: 4, fontSize: 18, textAlign: 'center' }}
            />
            <button className="btn btn-primary" disabled={busy || otpCode.length !== 6} style={{ width: '100%' }}>
              {busy ? 'Verifying…' : 'Verify & Sign In'}
            </button>
          </form>
          <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => { setTwoFa(null); setError('') }}>
            Back to Sign In
          </button>
        </div>
      </div>
    )
  }

  if (inviteToken) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1 style={{ marginTop: 0, marginBottom: 4 }}>Set Your Password</h1>
          <p className="muted" style={{ marginTop: 0, marginBottom: 16 }}>
            Secure Sub Admin Invitation · Root Admin never sees your password.
          </p>
          {inviteLoading && <div className="muted">Validating invitation link…</div>}
          {inviteError && <div className="alert alert-error">{inviteError}</div>}
          {inviteInfo && (
            <form onSubmit={acceptInvite}>
              <div style={{ background: 'rgba(112,44,50,0.06)', padding: 12, borderRadius: 10, marginBottom: 14, fontSize: 13 }}>
                <div><strong>{inviteInfo.full_name}</strong></div>
                <div className="muted">{inviteInfo.email} {inviteInfo.username && inviteInfo.username !== inviteInfo.email ? `· @${inviteInfo.username}` : ''}</div>
                {(inviteInfo.department || inviteInfo.designation) && (
                  <div className="muted">{[inviteInfo.designation, inviteInfo.department].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <label className="muted">Choose Password (8+ characters)</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                style={{ marginBottom: 10 }}
              />
              <label className="muted">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                style={{ marginBottom: 16 }}
              />
              <button className="btn btn-primary" disabled={busy} style={{ width: '100%' }}>
                {busy ? 'Activating Account…' : 'Set Password & Activate Account'}
              </button>
            </form>
          )}
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginTop: 14 }}
            onClick={() => {
              setInviteToken('')
              setInviteInfo(null)
              setInviteError('')
              window.history.replaceState({}, '', window.location.pathname)
            }}
          >
            Back to Sign In
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h1 style={{ marginTop: 0, marginBottom: 4 }}>🎓 B.T. Shahani Navin Hind English Primary School</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 18 }}>
          Maharashtra State Board · School Management &amp; Smart Learning Academy
        </p>

        <div className="row-gap" style={{ marginBottom: 16 }}>
          <button type="button" className={`btn ${mode === 'login' ? 'btn-primary' : ''}`} onClick={() => setMode('login')}>
            Sign In
          </button>
          <button type="button" className={`btn ${mode === 'register' ? 'btn-primary' : ''}`} onClick={() => setMode('register')}>
            Parent Sign Up
          </button>
        </div>

        {inviteDone && <div className="alert alert-ok">{inviteDone}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={submit}>
          {mode === 'register' && (
            <>
              <label className="muted">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required style={{ marginBottom: 10 }} />
              <label className="muted">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} style={{ marginBottom: 10 }} />
            </>
          )}
          <label className="muted">{mode === 'login' ? 'Email or Username' : 'Email'}</label>
          <input
            type={mode === 'login' ? 'text' : 'email'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ marginBottom: 10 }}
          />
          <label className="muted">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ marginBottom: 16 }} />
          <button className="btn btn-primary" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Parent Account'}
          </button>
        </form>

        {mode === 'login' && (
          <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div className="muted" style={{ marginBottom: 8 }}>Quick fill demo role (3 primary roles):</div>
            <div className="row-gap">
              {DEMOS.map(([label, e, p]) => (
                <button key={label} type="button" className="btn btn-sm" onClick={() => { setEmail(e); setPassword(p) }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
