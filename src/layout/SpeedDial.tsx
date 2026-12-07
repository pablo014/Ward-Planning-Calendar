import { useEffect, useState } from 'react'
import { NavLink } from 'react-router'
import type { NavItem } from './nav'

/** Mobile navigation: a floating button that fans out the page links. */
export function SpeedDial({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={`dial${open ? ' open' : ''}`}>
      <button type="button" className="dial-backdrop" aria-hidden tabIndex={-1} onClick={() => setOpen(false)} />
      <nav className="dial-items" aria-label="Pages" id="dial-items">
        {items.map((item, i) => (
          <NavLink
            key={item.to}
            to={item.to}
            end
            className="dial-item"
            style={{ transitionDelay: open ? `${i * 30}ms` : '0ms' }}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            <span className="dial-label">{item.label}</span>
            <span className="dial-icon" aria-hidden>
              {item.icon}
            </span>
          </NavLink>
        ))}
      </nav>
      <button
        type="button"
        className="dial-fab"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="dial-items"
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>{open ? '✕' : '☰'}</span>
      </button>
    </div>
  )
}
