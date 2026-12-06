export function Nav({ command }: { command: string }) {
  return (
    <nav>
      <div className="prompt">
        <b>mlv@sysdesign</b>:~$ {command}
      </div>
      <div className="links">
        <a className="on" href="#/">LESSONS</a>
      </div>
    </nav>
  )
}
