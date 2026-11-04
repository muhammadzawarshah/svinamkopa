'use client';

import {useEffect,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {useLang} from '@/components/LanguageProvider';
import styles from './PlanningModal.module.css';
import '@/styles/planning.css';

/** Native top-layer dialog keeps forms above the workspace and traps focus. */
export function PlanningModal({title,children,onClose,busy=false}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const {lang}=useLang();
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const overflow=document.body.style.overflow;
  element.showModal();
  document.body.style.overflow='hidden';
  return()=>{element.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
 },[]);
 return createPortal(<dialog ref={dialog} className={`pf planning-dialog ${styles.modal} no-print`} aria-label={title}
  onCancel={event=>{event.preventDefault();if(!busy)onClose();}}
  onClick={event=>{if(event.target!==event.currentTarget||busy)return;const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose();}}>
  <button type="button" className={styles.close} aria-label={lang==='lv'?'Aizvērt':'Close'} disabled={busy} onClick={onClose}><X size={20}/></button>
  {children}
 </dialog>,document.body);
}
