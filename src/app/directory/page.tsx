import { DirectoryWorkspace } from '@/components/directory/directory-workspace'
import './directory.css'

export const metadata = {
  title:'Chicagoland Dental Directory',
  description:'Explore general dental practices, compare ZIP codes and save offices across Chicagoland.',
}

export default function DirectoryPage() { return <DirectoryWorkspace /> }
