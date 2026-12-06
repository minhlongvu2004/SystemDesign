import { Nav } from './Nav'
import { LessonPage } from '../lesson/LessonPage'
import { loadBalancing } from '../lessons/load-balancing'

// Temporary (Task 8): real routing arrives in Task 11.
export default function App() {
  const onLesson = typeof location !== 'undefined' && location.hash.startsWith('#/lesson')
  return (
    <div className="wrap">
      <Nav command={onLesson ? loadBalancing.command : './lessons'} />
      <main>{onLesson ? <LessonPage lesson={loadBalancing} /> : null}</main>
    </div>
  )
}
