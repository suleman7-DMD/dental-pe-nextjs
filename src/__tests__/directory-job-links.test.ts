import { describe, it, expect } from 'vitest'
import { safeWebsite } from '../lib/directory/contact'
import { activeProfile, type ProfileNote } from '../lib/directory/profiles'

describe('public job evidence', () => {
  const link = 'https://www.indeed.com/viewjob?jk=1234567890abcdef'
  const note:ProfileNote = {link, kind:'history', text:'Previous campaign', scope:'office',
    date:'2026-12-20', tags:['recruiting_history']}
  it('keeps the complete historical observation in the directory', () => {
    expect(safeWebsite(link)).toEqual(link)
    expect(activeProfile({notes:[note]}, {}, note.date)?.notes).toEqual([note])
  })
  it('rejects tracking, redirects, imitators, applicant parameters and fragments', () => {
    for (const bad of [link+'#apply',link+'#',link+'&from=job',link+'a',link.slice(0,-1),
      link.replace('jk=', 'id='), link.replace('com/', 'com.example.org/'), link.replace('https:', 'http:'),
      link.replace('viewjob', 'apply'), link.replace('abc', 'ABC'),link.replace('?', '?apply=yes&')]) {
      expect(safeWebsite(bad)).toBeNull()
      expect(activeProfile({notes:[{...note,link:bad}]}, {}, note.date)?.notes).toBeUndefined()
    }
  })
})
