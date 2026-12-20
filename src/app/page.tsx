import {OpportunityFinder} from '@/components/opportunities/finder'
import './directory/directory.css'
import './opportunities.css'

export const metadata = {
  title:'Chicagoland Dental · Find a practice',
  description:'Find dental offices to approach in Chicagoland. Explore personal recommendations, compare drives and save your next steps.',
}

export default function Home() {
  return <OpportunityFinder/>
}
