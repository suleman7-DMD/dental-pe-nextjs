import type { DirectoryWebCheck } from '@/lib/supabase/queries/directory-web-checks'

// A past removal is an audit event. Never recirculate a discarded contact.
type OldRow = Pick<DirectoryWebCheck,'location_id'|'zip'|'reason'|'checked_at'>

export function removalSummary(item:OldRow) {
  return {
    location_id:item.location_id, zip:item.zip, practice_name:'Earlier listing',
    npi:'', state:'IL', city:null, doing_business_as:null, provider_last_name:null, network_id:null,
    address:null, phone:null, website:null, latitude:null, longitude:null,
    archive:{reason:item.reason, date:item.checked_at},
  }
}
export type RemovalSummary = ReturnType<typeof removalSummary>
