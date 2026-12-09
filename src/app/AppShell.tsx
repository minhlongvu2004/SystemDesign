import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const DrawerContext = createContext<{ toggle(): void; open: boolean }>({ toggle() {}, open: false })

/** The menu button pages put in their top bar; it only shows when the sidebar has folded into a drawer. */
export function MenuButton() {
  const d = useContext(DrawerContext)
  return (
    <button className="menu-btn" aria-label="Lessons menu" aria-expanded={d.open} aria-controls="sidebar" onClick={d.toggle}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </button>
  )
}

interface Props {
  sidebar: ReactNode
  children: ReactNode
  /** the sidebar folds into a drawer below this width: wider on lesson pages so the simulator keeps room */
  drawerBelow: 1024 | 1280
  /** changes on every navigation, so the drawer closes */
  navKey: string
}

export function AppShell({ sidebar, children, drawerBelow, navKey }: Props) {
  const [open, setOpen] = useState(false)
  const [lastKey, setLastKey] = useState(navKey)
  if (lastKey !== navKey) {
    setLastKey(navKey)
    setOpen(false)
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <DrawerContext.Provider value={{ open, toggle: () => setOpen(o => !o) }}>
      <div className={`shell drawer-${drawerBelow} ${open ? 'drawer-open' : ''}`}>
        <aside id="sidebar" className="sidebar" aria-label="Lessons">{sidebar}</aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
        <main className="content">{children}</main>
      </div>
    </DrawerContext.Provider>
  )
}
