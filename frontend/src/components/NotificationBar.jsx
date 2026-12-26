import React, { useEffect, useState } from 'react'
import { Bell, Check, Menu, X } from 'lucide-react'
import { api } from '../api.js'

export default function NotificationBar({ user, activeChild, onNavigate, menuOpen, sidebarOpen, onToggleMenu }) {
  const isTeacher = user.role === 'Teacher'
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [dismissedBannerId, setDismissedBannerId] = useState(null)

  async function load(nextPage = page) {
    try {
      const merged = []
      let totalUnread = 0

      // Unified platform calendar/announcement notifications (ALL roles!)
      const plat = await api(`/api/calendar-platform/notifications?page=${nextPage}&limit=10`)
      totalUnread += plat.unread_count || 0
      setTotal(plat.total || 0)
      for (const n of plat.notifications || []) {
        merged.push({
          id: n.id,
          event_id: n.event_id,
          title: n.title,
          body: n.body,
          time: n.created_at,
          is_read: Boolean(n.is_read),
          kind: 'platform',
        })
      }

      // Teacher class-reminder notifications (STRICTLY Teacher only!)
      if (isTeacher) {
        const tch = await api('/api/teacher/notifications')
        totalUnread += tch.unread_count || 0
        for (const n of tch.notifications || []) {
          merged.push({
            id: n.id,
            title: n.title,
            body: n.body,
            time: n.created_at,
            is_read: Boolean(n.is_read),
            kind: 'teacher',
          })
        }
      }

      merged.sort((a, b) => String(b.time).localeCompare(String(a.time)))
      setItems(merged)
      setUnread(totalUnread)
    } catch {}
  }

  useEffect(() => {
    load(page)
    const timer = setInterval(() => load(page), 30000)
    return () => clearInterval(timer)
  }, [user.id, page])

  async function markRead(item) {
    if (item.kind === 'teacher') {
      await api(`/api/teacher/notifications/${item.id}/read`, { method: 'PATCH' })
    } else {
      await api(`/api/calendar-platform/notifications/${item.id}/read`, { method: 'PATCH' })
    }
    load(page)
  }

  async function markAllRead() {
    await api('/api/calendar-platform/notifications/read-all', { method: 'PATCH' })
    if (isTeacher) {
      await api('/api/teacher/notifications/read-all', { method: 'PATCH' })
    }
    load(page)
  }

  const latestUnread = items.find((i) => !i.is_read && `${i.kind}-${i.id}` !== dismissedBannerId)

  return (
    <div className="notif-header-wrap">
      <header className="notif-topbar">
        <div className="notif-topbar-left">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleMenu}
            aria-label={menuOpen || sidebarOpen ? 'Toggle menu' : 'Open menu'}
          >
            <Menu size={19} />
          </button>
          <span className="topbar-title">B.T. Shahani Navin Hind English Primary School</span>
          <span className="badge badge-blue">{user.is_root_admin ? 'Root Admin' : user.role}</span>
          {user.role === 'Parent' && activeChild && (
            <span className="muted" style={{ fontSize: '0.84rem' }}>
              {activeChild.full_name} · {activeChild.standard_label}-{activeChild.division_name}
            </span>
          )}
        </div>

        <div className="notif-topbar-right">
          <button
            type="button"
            className="bell-icon-btn"
            onClick={() => { setOpen((v) => !v); if (!open) load(1) }}
            aria-label="Notifications"
          >
            <Bell size={19} />
            {unread > 0 && <span className="notif-dot-badge">{unread}</span>}
          </button>

          {open && (
            <div className="notif-dropdown">
              <div className="notif-dropdown-head">
                <strong style={{ fontSize: '0.86rem' }}>
                  Notifications ({unread} unread)
                </strong>
                <div className="row-gap">
                  {unread > 0 && (
                    <button type="button" className="link-btn" onClick={markAllRead}>Mark all read</button>
                  )}
                  <button type="button" className="link-btn" onClick={() => setOpen(false)}>Close</button>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="muted" style={{ padding: '18px 12px', textAlign: 'center', fontSize: '0.84rem' }}>
                  No new notifications
                </div>
              ) : (
                <div className="notif-list">
                  {items.slice(0, 12).map((n) => (
                    <div
                      key={`${n.kind}-${n.id}`}
                      className={`notif-item ${!n.is_read ? 'unread' : ''}`}
                      style={{ cursor: n.event_id ? 'pointer' : 'default' }}
                      onClick={() => {
                        if (n.event_id) {
                          markRead(n)
                          setOpen(false)
                          onNavigate('tt-calendar')
                        }
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{n.title}</div>
                        <div style={{ fontSize: '0.81rem', marginTop: 2 }}>{n.body}</div>
                        <div className="muted" style={{ fontSize: '0.73rem', marginTop: 3 }}>
                          {n.time} · {n.kind === 'teacher' ? 'Class Alert' : 'School Calendar'}
                        </div>
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          className="icon-btn-sm"
                          onClick={(e) => { e.stopPropagation(); markRead(n) }}
                          aria-label="Mark read"
                        >
                          <Check size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="notif-dropdown-foot" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                {total > page * 10 && (
                  <button type="button" className="btn btn-sm" onClick={() => setPage((p) => p + 1)}>
                    Load older
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => { setOpen(false); onNavigate('tt-calendar') }}
                >
                  Open School Calendar
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {latestUnread && (
        <div className="notif-banner">
          <span><strong>{latestUnread.title}:</strong> {latestUnread.body}</span>
          <div className="row-gap">
            <button type="button" className="btn btn-sm" onClick={() => markRead(latestUnread)}>Mark Read</button>
            <button
              type="button"
              className="icon-btn-light"
              onClick={() => setDismissedBannerId(`${latestUnread.kind}-${latestUnread.id}`)}
              aria-label="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
