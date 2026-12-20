import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export function DealArchive({children}:{children:React.ReactNode}) {
  return <main className="min-h-dvh px-4 pb-8 sm:px-8">
    <section className="mx-auto max-w-[1380px]">
      <nav aria-label="Deal archive" className="mb-6 flex flex-wrap items-center gap-5 border-b border-slate-200 py-5 text-sm">
        <Link href="/directory" className="mr-auto inline-flex items-center gap-2 font-medium text-teal-800 hover:underline"><ArrowLeft className="size-4"/>Practice directory</Link>
        <Link href="/deal-flow" className="hover:underline">Deal history</Link>
        <Link href="/research" className="hover:underline">Sponsor research</Link>
      </nav>
      <p className="mb-4 text-xs leading-5 text-slate-600">Historical national deal data. Check a practice’s own sources for current local affiliations.</p>
      {children}
    </section>
  </main>
}
