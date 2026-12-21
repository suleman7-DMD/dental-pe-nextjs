import {OpportunityFinder} from '@/components/opportunities/finder'
import './directory/directory.css'
import './opportunities.css'
import '@/components/explore/explore.css'
import '@/components/explore/intelligence.css'

export const metadata = {
  title:'Chicagoland Dental · Explore the market',
  description:'Explore Chicagoland dental offices, compare residents and office supply, find dentist jobs and investigate paths to ownership.',
}

export default function Home() {
  return <OpportunityFinder/>
}
