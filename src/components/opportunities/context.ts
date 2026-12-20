'use client'

import {createContext, useContext} from 'react'
import type {Shortlist} from '@/lib/directory/shortlist'
import type {Criterion} from '@/lib/opportunities/evidence'
import type {Index, Preferences, Search} from '@/lib/opportunities/recommend'
import type {Journal, Screens} from './hooks'

export type Editor = 'practice' | 'payment' | 'area' | 'drive'
export type Sheet = Editor | 'method' | 'saved' | 'menu' | 'search' | 'pin' | 'about' | 'list' | 'colors' | 'compare' | 'roles'
export interface FinderState {
  index: Index
  search: Search
  prefs: Preferences
  preview?: Criterion
  endPreview: () => void
  journal: Journal
  book: Shortlist
  screens: Screens
  date: string
  selectArea: (zip: string) => void
  open: (id: string) => void
  show: (name: Sheet) => void
  close: () => void
  top: () => void
  focus: (id: string) => void
  setHover: (id: string) => void
  hover: string
  apply: (prefs: Preferences) => void
  saveArea: (zip: string) => void
  notify: (text: string) => void
}
export const FinderContext = createContext<FinderState | null>(null)
export function useFinder() {
  const ctx = useContext(FinderContext)
  if (!ctx) throw new Error('Missing opportunities workspace')
  return ctx
}
