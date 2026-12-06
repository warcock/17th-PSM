import { PageHeader } from '../components/ui'
import { Construction } from 'lucide-react'

/**
 * Structural placeholder for modules that are scheduled but not yet built.
 * Each route gets its own copy so the navigation and information
 * architecture are real while the workflows land in later phases.
 */
export default function ModulePlaceholder({
  eyebrow,
  title,
  description,
  planned,
}: {
  eyebrow: string
  title: string
  description: string
  planned: string[]
}) {
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow={eyebrow} title={title} sub={description} />
      <section className="card p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-amberSoft text-amber flex items-center justify-center shrink-0">
            <Construction size={18} />
          </div>
          <div>
            <div className="font-semibold text-ink text-[14px] mb-1">Section reserved · not yet operational</div>
            <p className="text-[13px] text-muted leading-relaxed mb-4">
              This area is part of the SASP personnel lifecycle platform. The database schema,
              navigation entry, and permission gates are in place; the working interface will be
              delivered in an upcoming phase. No records are stored here yet.
            </p>
            <div className="eyebrow mb-2">Planned capability</div>
            <ul className="space-y-1.5">
              {planned.map((p) => (
                <li key={p} className="flex items-center gap-2.5 text-[13px] text-inkSoft">
                  <span className="w-1 h-1 rounded-full bg-accent" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
