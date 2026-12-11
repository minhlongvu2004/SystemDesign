import { useCallback, useEffect, useState } from 'react'
import { AppShell } from './AppShell'
import { Sidebar } from './Sidebar'
import { NotesPage } from './NotesPage'
import { lessonHash, mapHash, parseHash } from './route'
import { HomePage } from '../home/HomePage'
import { LessonPage } from '../lesson/LessonPage'
import { LESSONS, SECTIONS } from '../lessons'
import { useProgress } from '../progress/useProgress'
import { homeSection, sectionWaypoints } from '../trail/model'

const currentHash = () => (typeof location === 'undefined' ? '' : location.hash)

export default function App() {
  const [hash, setHash] = useState(currentHash)
  const prog = useProgress()
  // a section the learner folded shut in the sidebar (only the shown section can be folded)
  const [folded, setFolded] = useState<string | null>(null)

  useEffect(() => {
    const onChange = () => { setHash(currentHash()); setFolded(null); window.scrollTo?.(0, 0) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  /** change the address without a page jump (selecting a waypoint) */
  const replaceHash = useCallback((h: string) => {
    history.replaceState(null, '', h)
    setHash(h)
  }, [])

  const route = parseHash(hash, LESSONS, prog.progress)
  const lesson = route.page === 'lesson' ? LESSONS.find(l => l.id === route.id) : undefined
  const viewSection = lesson ? lesson.section : route.page === 'map' || route.page === 'notes' ? route.section : homeSection(SECTIONS, LESSONS, prog.progress)
  const openSection = folded === viewSection ? null : viewSection

  const onSectionClick = (id: string) => {
    if (id === viewSection && !lesson) setFolded(f => (f === id ? null : id))
    else location.hash = mapHash(id)
  }

  const sidebar = (
    <Sidebar sections={SECTIONS} lessons={LESSONS} progress={prog.progress} openSection={openSection} activeLesson={lesson?.id} activeNotes={route.page === 'notes' ? route.section : undefined} onSectionClick={onSectionClick} />
  )

  if (route.page === 'lesson' && lesson) {
    const sectionIndex = SECTIONS.findIndex(s => s.id === lesson.section)
    return (
      <AppShell sidebar={sidebar} drawerBelow={1280} navKey={hash}>
        <LessonPage
          key={lesson.id}
          lesson={lesson}
          saved={{ design: prog.progress.lessons[lesson.id]?.design, parts: prog.progress.lessons[lesson.id]?.parts, stage: route.stage }}
          onStageChange={s => history.replaceState(null, '', lessonHash(lesson.id, s))}
          onAccepted={d => prog.accept(lesson.id, d)}
          onDesignChange={d => prog.saveDesign(lesson.id, d)}
          onPartDone={p => prog.partDone(lesson.id, p)}
          onQuizScore={s => prog.quizScore(lesson.id, s)}
          trail={{ sectionTitle: SECTIONS[sectionIndex]?.title ?? '', sectionIndex: Math.max(0, sectionIndex), waypoints: sectionWaypoints(lesson.section, LESSONS, prog.progress) }}
        />
      </AppShell>
    )
  }
  const notesSection = route.page === 'notes' ? SECTIONS.find(s => s.id === route.section) : undefined
  if (notesSection) {
    return (
      <AppShell sidebar={sidebar} drawerBelow={1024} navKey={hash}>
        <NotesPage key={notesSection.id} section={notesSection} sections={SECTIONS} />
      </AppShell>
    )
  }
  return (
    <AppShell sidebar={sidebar} drawerBelow={1024} navKey={hash}>
      <HomePage
        lessons={LESSONS}
        sections={SECTIONS}
        progress={prog.progress}
        sectionId={viewSection}
        selected={route.page === 'map' ? route.lesson : undefined}
        note={route.page === 'home' ? route.note : undefined}
        onSelect={id => replaceHash(mapHash(viewSection, id))}
      />
    </AppShell>
  )
}
