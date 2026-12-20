import { redirect } from 'next/navigation'

export default async function OfficeCensusPage({searchParams}: {
  searchParams: Promise<{zip?:string; nearby?:string}>
}) {
  const {zip,nearby} = await searchParams
  const section = zip && /^6\d{4}$/.test(zip) ? 'zip='+zip : 'tab=zips'
  redirect('/directory?' + section + (nearby === '1' ? '&nearby=1' : ''))
}
