import {parseFeed} from '@/lib/directory/daily-jobs'

const url='https://raw.githubusercontent.com/suleman7-DMD/dental-pe-tracker/directory-job-feed/directory/feeds/jobs.v1.json'

// One public snapshot for everyone. No search terms or office IDs go upstream.
export async function GET() {
  try {
    const res=await fetch(url, {redirect:'error',signal:AbortSignal.timeout(10000),next:{revalidate:300}})
    if (!res.ok || Number(res.headers.get('content-length'))>500000) throw Error()
    const body=await res.text()
    if (body.length>500000) throw Error()
    return Response.json(parseFeed(JSON.parse(body)),{headers:{'Cache-Control':'public, max-age=60, s-maxage=120'}})
  } catch {
    return Response.json({error:'Daily job checks unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
