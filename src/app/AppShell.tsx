import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

interface Drawer {
  open: boolean
  toggle(): void
  menuRef?: RefObject<HTMLButtonElement | null>
}
const DrawerContext = createContext<Drawer>({ toggle() {}, open: false })

/** The menu button pages put in their top bar; it only shows when the sidebar has folded into a drawer. */
export function MenuButton() {
  const d = useContext(DrawerContext)
  return (
    <button ref={d.menuRef} className="menu-btn" aria-label="Lessons menu" aria-expanded={d.open} aria-controls="sidebar" onClick={d.toggle}>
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
  const sideRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    // focus follows the drawer: into it when it opens, back to the menu button when it closes
    if (open) sideRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    else if (wasOpen.current && sideRef.current?.contains(document.activeElement)) menuRef.current?.focus()
    wasOpen.current = open
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <DrawerContext.Provider value={{ open, toggle: () => setOpen(o => !o), menuRef }}>
      <div className={`shell drawer-${drawerBelow} ${open ? 'drawer-open' : ''}`}>
        <aside ref={sideRef} id="sidebar" className="sidebar" aria-label="Lessons">{sidebar}</aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
        <main className="content">{children}</main>
      </div>
    </DrawerContext.Provider>
  )
}
