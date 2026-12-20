'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, X } from 'lucide-react'
import { type ReviewLead, REASONS } from '@/lib/directory/edition'
import { decision, decisionsFile, type Decision } from '@/lib/directory/review'
import { downloadText } from '@/lib/directory/explore'

const batchKey = 'chicago-office-reviews-1'
const control = 'mt-1 block w-full rounded-xl border border-[#DBE4DA] bg-white px-3 py-2.5 text-base font-normal text-[#233C30] outline-[#28735E] sm:text-sm'
const primary = 'rounded-xl bg-[#245743] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#193E31]'

export function useReviewBatch(revision: string) {
  const [selected, select] = useState<ReviewLead>()
  const [error, failed] = useState(false)
  const [items, set] = useState<Decision[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(batchKey) || '[]')
      return Array.isArray(saved) ? saved.filter(d => d?.id && d.basis) : []
    } catch { return [] }
  })
  function save(rows: Decision[]) {
    set(rows)
    try { localStorage.setItem(batchKey, JSON.stringify(rows)); failed(false) }
    catch { failed(true) }
    select(undefined)
  }
  const current = items.filter(x => x.basis === revision)
  return {selected, select, error, current,
    older:items.filter(x => x.basis !== revision),
    change:(row:Decision) => save([...items.filter(d => d.id !== row.id || d.basis !== revision), row]),
    discard:(id:string, basis:string) => save(items.filter(d => d.id !== id || d.basis !== basis))}
}

type Batch = ReturnType<typeof useReviewBatch>
function download(items: Decision[]) {
  downloadText(decisionsFile(items), 'office-reviews-' + items[0].basis.slice(0,10) + '.jsonl', 'application/x-ndjson')
}

export function ReviewBatch({batch}: {batch:Batch}) {
  const older = [...new Set(batch.older.map(d => d.basis))]
  if (!(batch.current.length || older.length)) return null
  return <div className="space-y-2 rounded-2xl border border-[#D8E5D7] bg-[#F4F8F2] p-4 text-xs leading-5 text-[#385847]">
    {batch.error && <p role="alert" className="text-red-900">Browser storage is unavailable. Download your batch before leaving.</p>}
    {batch.current.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p><b>{batch.current.length} staged in this browser</b> · Across all ZIPs</p>
        <button type="button" className="flex items-center gap-1.5 font-semibold underline" onClick={() => download(batch.current)}>
          <Download className="size-3.5" /> Download decisions
        </button>
      </div>
      <details>
        <summary className="cursor-pointer font-medium">Review and apply this batch</summary>
        <ul className="my-2 max-h-52 divide-y divide-[#DCE7DD] overflow-auto">
          {batch.current.map(d => <li key={d.id} className="flex items-start justify-between gap-3 py-2">
            <p className="min-w-0 break-words">{d.action === 'include' ? d.name + ' · ' + d.zip : 'Hold · ' + d.id}<br />{d.note}</p>
            <button className="underline" onClick={() => batch.discard(d.id, d.basis)}>Discard</button>
          </li>)}
        </ul>
        <p>Download the file. In the tracker checkout, validate the batch before publishing.</p>
        <code className="my-2 block break-all rounded-lg bg-white p-2">./directory/run apply --preview --file ~/Downloads/office-reviews-{batch.current[0].basis.slice(0,10)}.jsonl</code>
        <p>Replace <code>--preview</code> with <code>--publish</code> when ready. <a className="underline" href="https://github.com/suleman7-DMD/dental-pe-tracker/tree/main/directory" target="_blank" rel="noreferrer">Operator guide</a></p>
      </details>
    </>}
    {older.map(basis => {
      const saved = batch.older.filter(d => d.basis === basis)
      return <details key={basis}>
        <summary className="cursor-pointer">{saved.length} saved from edition {basis.slice(0,10)} · Check against the latest data</summary>
        <button className="py-2 underline" onClick={() => download(saved)}>Download earlier batch</button>
        {saved.map(d => <div key={d.id} className="flex justify-between gap-3 py-1">
          <p className="min-w-0 break-words">{d.id} · {d.note}</p>
          <button className="underline" onClick={() => batch.discard(d.id, d.basis)}>Discard</button>
        </div>)}
      </details>
    })}
  </div>
}

export function ReviewEditor({batch, row, revision, city}: {batch:Batch; row:ReviewLead; revision:string; city?:string}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const saved = batch.current.find(d => d.id === row.id)
  const details = saved?.action === 'include' ? saved : undefined
  const [include, setInclude] = useState(!!details)
  const [error, setError] = useState('')
  const [opened] = useState(revision)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function stage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (opened !== revision) return setError('The edition changed. Reopen the lead before saving a decision.')
    try { batch.change(decision(row, revision, new FormData(e.currentTarget), new Date())) }
    catch (err) { setError(err instanceof Error ? err.message : 'Check the decision.') }
  }
  const fields = [
    ['name','Public practice name', details?.name ?? row.name],
    ['address','Street address and suite', details?.address ?? row.address],
    ['city','City',details?.city ?? city],['zip','ZIP',details?.zip ?? row.zip],
    ['phone','Business phone',details?.phone],['website','Office website (optional)',details?.website],
  ] as const
  return <dialog ref={dialog} aria-labelledby="review-title" onCancel={e => {e.preventDefault(); batch.select(undefined)}}
    className="m-auto max-h-[91dvh] w-[min(94vw,570px)] overflow-auto overscroll-contain rounded-3xl bg-white text-[#263F33] shadow-xl backdrop:bg-[#0A241C]/40">
    <form onSubmit={stage} className="space-y-4 p-5 text-[13px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="review-title" className="break-words text-base font-semibold">{row.name || 'Review lead'}</h2>
          <p className="mt-1 text-xs text-[#586D60]">{row.zip} · {REASONS[row.reason] ?? row.reason} · {row.id}</p>
        </div>
        <button type="button" aria-label="Close review" onClick={() => batch.select(undefined)} className="rounded-full border border-[#D8E2D9] p-2"><X className="size-4" /></button>
      </div>
      <label className="block font-medium">Decision
        <select aria-label="Decision" className={control} name="action" value={include ? 'include' : 'hold'} onChange={e => setInclude(e.target.value === 'include')}>
          <option value="hold">Set aside with evidence</option>
          <option value="include">Include a confirmed general office</option>
        </select>
      </label>
      <fieldset disabled={!include} hidden={!include}>
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([k,label,v]) => <label className={k === 'city' || k === 'zip' ? 'font-medium' : 'col-span-2 font-medium'} key={k}>{label}
            <input className={control} name={k} required={k !== 'website'} defaultValue={v || ''} type={k === 'website' ? 'url' : k === 'phone' ? 'tel' : 'text'} autoComplete="off" maxLength={k === 'website' ? 512 : 200} /></label>)}
        </div>
        <label className="mt-4 flex items-start gap-2 leading-5">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[#235846]" name="confirmed" required />
          I checked the name, address, business phone, current operation and adult general dental care.
        </label>
      </fieldset>
      <label className="block font-medium">Evidence links
        <textarea className={control} name="links" rows={2} maxLength={5150} placeholder="One public HTTPS link per line" defaultValue={saved?.links.join('\n')} required />
      </label>
      <label className="block font-medium">Public explanation
        <textarea className={control} name="note" rows={3} required maxLength={650} defaultValue={saved?.note} placeholder="Summarize the evidence and any discrepancies." />
      </label>
      <p className="text-xs leading-5 text-[#566C60]">Staged decisions stay in this browser until exported. Include public business details only. Leave uncertain leads in the queue.</p>
      {error && <p role="alert" className="text-red-900">{error}</p>}
      <div className="flex items-center justify-end gap-4">
        <button type="button" className="font-medium" onClick={() => batch.select(undefined)}>Cancel</button>
        <button type="submit" className={primary}>{saved ? 'Update decision' : 'Add to batch'}</button>
      </div>
    </form>
  </dialog>
}
