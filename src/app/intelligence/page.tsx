import { redirect } from 'next/navigation'

// This view relied on retired practice estimates. Send old bookmarks to the live edition.
export default function Page() {
  redirect('/directory?info=notes')
}
