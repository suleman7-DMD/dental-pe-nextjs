'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Panel({title,children,heading,close,footer,tools,small=false}: {
  title:string; children:ReactNode; close:()=>void; footer?:ReactNode; tools?:ReactNode; heading?:ReactNode; small?:boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  },[])
  return <dialog ref={dialog} aria-label={title} className={'dir-panel'+(small ? ' small' : '')}
    onCancel={e => {e.preventDefault();close()}} onClick={e => {if (e.target === e.currentTarget) close()}}>
    <div className="dir-panel-inner">
      <header className="dir-panel-header">
        <div className="min-w-0 flex-1">{heading ?? <h2>{title}</h2>}</div>
        {tools}
        <button type="button" className="dir-icon" aria-label={'Close '+title.toLowerCase()} onClick={close} autoFocus><X /></button>
      </header>
      <div className="dir-panel-body">{children}</div>
      {footer && <div className="dir-panel-footer">{footer}</div>}
    </div>
  </dialog>
}
