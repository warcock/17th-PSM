import { useMemo, useState } from 'react'
import { useDatabase } from '../lib/store'
import { PageHeader, SearchInput, EmptyState } from '../components/ui'
import { formatDate } from '../lib/seed'
import { ScrollText } from 'lucide-react'

const PAGE = 50

export default function Audit() {
  const { db } = useDatabase()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  const rows = useMemo(() => {
    if (!db) return []
    const q = query.toLowerCase()
    return db.audit.filter((a) => !q || `${a.actor} ${a.action} ${a.summary} ${a.entity}`.toLowerCase().includes(q))
  }, [db, query])

  if (!db) return null

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const slice = rows.slice(page * PAGE, (page + 1) * PAGE)

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Audit log"
        sub="Immutable record of administrative changes — who changed what, and when."
      />

      <div className="flex items-center gap-3 mb-5">
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(0) }} placeholder="Search actors, actions…" className="w-80" />
        <span className="text-[12px] text-muted ml-auto">{rows.length} entries</span>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-ivory/50">
                <th className="th">Timestamp</th>
                <th className="th">Actor</th>
                <th className="th">Action</th>
                <th className="th">Entity</th>
                <th className="th">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lineSoft/70">
              {slice.map((a) => (
                <tr key={a.id} className="hover:bg-ivory/40 transition-colors">
                  <td className="td font-mono text-[11px] text-muted whitespace-nowrap">{formatDate(a.at?.slice(0, 10))} {new Date(a.at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="td font-medium text-ink text-[12.5px]">{a.actor}</td>
                  <td className="td"><span className="font-mono text-[11px] text-accent">{a.action}</span></td>
                  <td className="td text-[12px] text-muted">{a.entity}</td>
                  <td className="td text-[12.5px] text-inkSoft max-w-[380px] truncate">{a.summary}</td>
                </tr>
              ))}
              {slice.length === 0 && (
                <tr><td colSpan={5}><EmptyState title="No audit entries" sub="Administrative actions will be logged here." /></td></tr>
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-lineSoft">
            <span className="text-[11.5px] text-muted">Page {page + 1} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
              <button className="btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 text-[11.5px] text-muted">
        <ScrollText size={13} /> Audit entries are append-only and retained for the life of the deployment.
      </div>
    </div>
  )
}
