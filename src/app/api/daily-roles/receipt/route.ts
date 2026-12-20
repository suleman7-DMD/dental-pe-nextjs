import {jobsResponse} from '@/lib/jobs/service'

export const dynamic='force-dynamic'
export const runtime='nodejs'
export const maxDuration=60

export function GET() {
  return jobsResponse('receipt')
}
