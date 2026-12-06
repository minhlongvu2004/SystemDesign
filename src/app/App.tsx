import { useEffect, useState } from 'react'
import { Nav } from './Nav'
import { lessonHash, parseHash } from './route'
import { HomePage } from '../home/HomePage'
import { LessonPage } from '../lesson/LessonPage'
import { LESSONS, SECTIONS } from '../lessons'
import { useProgress } from '../progress/useProgress'

const currentHash = () => (typeof location === 'undefined' ? '' : location.hash)

export default function App() {
  const [hash, setHash] = useState(currentHash)
  const prog = useProgress()

  useEffect(() => {
    const onChange = () => { setHash(currentHash()); window.scrollTo?.(0, 0) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const route = parseHash(hash, LESSONS, prog.progress)
  const lesson = route.page === 'lesson' ? LESSONS.find(l => l.id === route.id) : undefined

  return (
    <div className="wrap">
      <Nav command={lesson ? lesson.command : './lessons'} />
      <main>
        {route.page === 'lesson' && lesson ? (
          <LessonPage
            key={lesson.id}
            lesson={lesson}
            saved={{ design: prog.progress.lessons[lesson.id]?.design, parts: prog.progress.lessons[lesson.id]?.parts, stage: route.stage }}
            onStageChange={s => history.replaceState(null, '', lessonHash(lesson.id, s))}
            onAccepted={d => prog.accept(lesson.id, d)}
            onDesignChange={d => prog.saveDesign(lesson.id, d)}
            onPartDone={p => prog.partDone(lesson.id, p)}
            onQuizScore={s => prog.quizScore(lesson.id, s)}
          />
        ) : (
          <HomePage lessons={LESSONS} sections={SECTIONS} progress={prog.progress} note={route.page === 'home' ? route.note : undefined} />
        )}
      </main>
    </div>
  )
}
