'use client'

import {createContext, useContext} from 'react'
import type {Shortlist} from '@/lib/directory/shortlist'
import type {Criterion} from '@/lib/opportunities/evidence'
import type {Index, Preferences, Search} from '@/lib/opportunities/recommend'
import type {NotebookState} from '../explore/use-notebook'
import type {Planner} from '../explore/use-planner'
import type {Site} from '@/lib/explore/study'
import type {End} from '@/lib/explore/drive'
import type {Watch} from '@/lib/explore/notebook'
import type {Journal, Screens} from './hooks'
import type {Board} from '../jobs/use-board'
import type {Flag} from '@/lib/jobs/board'

export type Editor = 'practice' | 'payment' | 'area' | 'drive'
export type Sheet = Editor | 'method' | 'saved' | 'menu' | 'search' | 'pin' | 'about' | 'list' | 'colors' | 'quick' | 'compare' | 'roles' | 'job-filters'
export interface FinderState {
  board: Board
  hiring: boolean
  jobView: (on:boolean,flag?:Flag) => void
  index: Index
  search: Search
  prefs: Preferences
  preview?: Criterion
  endPreview: () => void
  journal: Journal
  planner: Planner
  locate: (pin:Site,end?:End)=>void
  investigate: (id:string,mode:'drive'|'study'|'reach')=>void
  notebook: NotebookState
  revisit: (w:Watch) => void
  stale: boolean
  book: Shortlist
  screens: Screens
  date: string
  selectArea: (zip: string) => void
  open: (id: string,job?:string) => void
  show: (name: Sheet) => void
  close: () => void
  top: () => void
  focus: (id: string,job?:string) => void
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
