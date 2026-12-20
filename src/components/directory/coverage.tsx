'use client'

import { useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { REASONS, REVIEW_GROUPS, SIGNALS, type ReviewLead } from '@/lib/directory/edition'
import { matches, normalize, tokens } from '@/lib/directory/explore'
import type { DirectorySnapshot } from '@/lib/directory/live-directory'
import { number } from '@/lib/directory/markets'
import { Pagination } from './office-list'
import { ReviewBatch, ReviewEditor, useReviewBatch } from './review-editor'

const leads = {iema: 'Illinois facility', legacy: 'Earlier directory', pilot: 'Research pilot', lead: 'New lead'}
function searchUrl(r: ReviewLead) {
  const q = [r.name, r.address, r.zip, 'IL dentist'].filter(Boolean).join(' ')
  return 'https://www.google.com/search?q=' + encodeURIComponent(q)
}

export function ReviewList({ rows, query, onOpen, zips, revision }: {
  rows: ReviewLead[]; query: string; onOpen: (id: string) => void
  zips: DirectorySnapshot['zips']; revision: string
}) {
  const [reason, setReason] = useState('all')
  const batch = useReviewBatch(revision)
  const [group, setGroup] = useState('all')
  const [page, setPage] = useState(1)
  const top = useRef<HTMLDivElement>(null)
  const scoped = useMemo(() => {
    const parts = tokens(query)
    return rows.filter(r => matches(normalize([r.name, r.address, r.id, r.zip, REASONS[r.reason]].join(' ')), parts))
  }, [rows, query])
  const list = group === 'all' ? scoped : scoped.filter(r => (r.bucket ?? 'conflict') === group)
  const reasons = [...new Set(list.map(r => r.reason))].sort((a,b) => (REASONS[a] ?? a).localeCompare(REASONS[b] ?? b))
  const selected = reasons.includes(reason) ? reason : 'all'
  const filtered = selected === 'all' ? list : list.filter(r => r.reason === selected)
  const pages = Math.max(1, Math.ceil(filtered.length / 32)), current = Math.min(page, pages)
  return <section className="space-y-3">
    <p className="max-w-3xl text-[13px] leading-5 text-[#56695F]">These leads stay out of office counts and the map. A lead can be a duplicate, an old listing or a separate suite. Some earlier contacts are withheld because they may belong to another business or a residence.</p>
    <ReviewBatch batch={batch} />
    {batch.selected && <ReviewEditor batch={batch} row={batch.selected} revision={revision} city={zips.find(z => z.zip === batch.selected?.zip)?.city} />}
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Review categories">
      {Object.entries({all:'All leads', ...REVIEW_GROUPS}).map(([key, label]) => {
        const total = key === 'all' ? scoped.length : scoped.filter(r => (r.bucket ?? 'conflict') === key).length
        return <button type="button" key={key} aria-pressed={key === group} onClick={() => {
          setGroup(key); setReason('all'); setPage(1)
        }} className={'rounded-full border px-3 py-2 text-xs font-medium ' + (group === key
          ? 'border-[#214838] bg-[#214838] text-white' : 'border-[#D9E4D8] bg-white text-[#465F51] hover:bg-[#F6F9F4]')}>
          {label} <span className="ml-1 tabular-nums opacity-80">{number(total)}</span>
        </button>
      })}
    </div>
    <div ref={top} className="flex scroll-mt-4 flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-[#273E32]">{number(filtered.length)} review leads</h2>
      <select aria-label="Reason for review" className="max-w-full rounded-xl border border-[#DFE5DB] bg-white p-2.5 text-xs" value={selected} onChange={e => {setReason(e.target.value); setPage(1)}}>
        <option value="all">All reasons</option>
        {reasons.map(k => <option value={k} key={k}>{REASONS[k] ?? k} ({list.filter(r => r.reason === k).length})</option>)}
      </select>
    </div>
    <div className="divide-y divide-[#ECF0E9] rounded-2xl border border-[#DFE6DB] bg-white">
      {filtered.slice((current - 1) * 32, current * 32).map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs sm:grid sm:grid-cols-[1.3fr_1fr_100px] sm:px-5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#244234]">{r.name || leads[r.source]}</p>
          <p className="mt-1 text-[#637469]">{[r.address,r.zip,leads[r.source]].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="min-w-0">
          <p className="font-medium text-[#8A5F1C]">{REASONS[r.reason] || r.reason}</p>
          {!!r.signals?.length && <p className="mt-1 text-[11px] leading-4 text-[#566D60]">{r.signals.map(s => SIGNALS[s]).join(' · ')}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[#19654E] sm:grid sm:justify-items-end">
          <button type="button" className="rounded-lg border border-[#D9E4D7] px-2.5 py-2 font-medium hover:bg-[#F1F6EF]" onClick={() => batch.select(r)}>{batch.current.some(d => d.id === r.id) ? 'Edit decision' : 'Log decision'}</button>
          {r.match && <button className="hover:underline" onClick={() => onOpen(r.match!)}>Possible match</button>}
          {r.name && <a href={searchUrl(r)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline"><Search className="size-3" />Research</a>}
          {r.source === 'iema' && r.id.startsWith('iema-') && <a href={'https://public.iema.state.il.us/RadHealthFacilitySearch/Facility?facilityId=' + encodeURIComponent(r.id.slice(5))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">Registry <ArrowUpRight className="size-3.5" /></a>}
        </div>
      </div>)}
      <Pagination page={current} pages={pages} onChange={n => {setPage(n); top.current?.scrollIntoView({block:'start'})}} />
    </div>
  </section>
}
