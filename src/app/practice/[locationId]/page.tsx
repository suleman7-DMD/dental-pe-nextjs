import { redirect } from 'next/navigation'
import { resolveOfficeLink } from '@/lib/directory/current'

export const dynamic = 'force-dynamic'

export default async function PracticePage({params}: {params: Promise<{locationId:string}>}) {
  const {locationId} = await params
  // An old bookmark must never fall back to the retired ownership dossier.
  const destination = await resolveOfficeLink(locationId).catch(() => '/directory?unavailable=1')
  redirect(destination)
}
