type ModulePageProps = {
  title: string
  summary: string
  phase: string
}

export function ModulePage({ title, summary, phase }: ModulePageProps) {
  return (
    <section className="page">
      <header className="page-header">
        <p className="eyebrow">{phase}</p>
        <h1>{title}</h1>
        <p className="lede">{summary}</p>
      </header>
    </section>
  )
}
