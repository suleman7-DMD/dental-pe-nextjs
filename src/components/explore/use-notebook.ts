'use client'

import {useCallback,useEffect,useRef,useState} from 'react'
import {NOTEBOOK,readBook,emptyBook,visit,watch,type Notebook,type Watch} from '@/lib/explore/notebook'

export function useNotebook() {
  const [book,set]=useState(emptyBook)
  const [loaded,ready]=useState(false)
  const [failed,error]=useState(false)
  const current=useRef(book)
  useEffect(()=>{
    function restore(e?:StorageEvent) {
      if(e?.key && e.key!==NOTEBOOK)return
      try {current.current=readBook(localStorage.getItem(NOTEBOOK));set(current.current);error(false)}
      catch {error(true)}
      ready(true)
    }
    restore()
    window.addEventListener('storage',restore)
    return ()=>window.removeEventListener('storage',restore)
  },[])
  const store=useCallback((next:Notebook)=>{
    if(current.current===next)return
    current.current=next
    set(next)
    try {localStorage.setItem(NOTEBOOK,JSON.stringify(next));error(false)}catch{error(true)}
  },[])
  const mark=useCallback((zip:string,day:string,office?:string)=>store(visit(current.current,zip,day,office)),[store])
  const save=useCallback((w:Watch,remove=false)=>store(watch(current.current,w,remove)),[store])
  const clearHistory=useCallback(()=>store({...current.current,visits:[]}),[store])
  return {...book,loaded,failed,mark,save,clearHistory}
}
export type NotebookState=ReturnType<typeof useNotebook>
