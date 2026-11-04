'use client';

import {useEffect,useId,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {CalendarDays,ChevronLeft,ChevronRight,Check,Clock3} from 'lucide-react';
import {useLang} from '@/components/LanguageProvider';
import {translateUiText} from '@/lib/platform-i18n';
import {assignmentDayKey,assignmentLevel,assignmentMonthDays,groupTaskAssignments,groupCalendarEntries,type CalendarEntry,type TaskAssignment} from '@/lib/task-assignment-calendar';
import styles from './TaskAssignmentCalendar.module.css';

type ActiveDay={key:string;date:Date;left:number;top:number;maxHeight:number};
export function TaskAssignmentCalendar({tasks,now,entries=[],meetings=false}:{tasks:TaskAssignment[];now:number;entries?:CalendarEntry[];meetings?:boolean}){
 const {lang}=useLang(),lv=lang==='lv',locale=lv?'lv-LV':'en-GB';
 const today=new Date(now),todayKey=assignmentDayKey(today);
 const [month,setMonth]=useState(()=>new Date(today.getFullYear(),today.getMonth(),1));
 const [view,setView]=useState<'month'|'year'>('month');
 const [selected,setSelected]=useState(todayKey),[active,setActive]=useState<ActiveDay|null>(null);
 const root=useRef<HTMLDivElement>(null),popup=useRef<HTMLDivElement>(null),pendingFocus=useRef(false);
 const closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null),tooltipId=useId();
 const byDay=useMemo(()=>groupTaskAssignments(tasks),[tasks]),events=useMemo(()=>groupCalendarEntries(entries),[entries]);
 const year=month.getFullYear(),monthIndex=month.getMonth();
 const days=useMemo(()=>assignmentMonthDays(year,monthIndex),[year,monthIndex]);
 const years=[...new Set([today.getFullYear(),year,...[...byDay.keys(),...events.keys()].map(key=>Number(key.slice(0,4)))])].sort((a,b)=>b-a);
 const label=(en:string,la:string)=>lv?la:en;
 const dateLabel=(date:Date)=>date.toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'});
 const dateTime=(value:string)=>new Date(value).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'});
 const countLabel=(n:number)=>lv?`${n} ${n===1?'uzdevums':'uzdevumi'}`:`${n} task${n===1?'':'s'}`;
 const selectedDate=new Date(Number(selected.slice(0,4)),Number(selected.slice(5,7))-1,Number(selected.slice(8,10)));
 const selectedTasks=byDay.get(selected)??[],selectedEvents=events.get(selected)??[];
 const prefix=view==='year'?`${year}-`:`${year}-${String(monthIndex+1).padStart(2,'0')}-`;
 const assignmentCount=[...byDay].filter(([key])=>key.startsWith(prefix)).reduce((sum,[,rows])=>sum+rows.length,0);
 const eventCount=[...events].filter(([key])=>key.startsWith(prefix)).reduce((sum,[,rows])=>sum+rows.length,0);
 const focusKey=selected.startsWith(view==='year'?`${year}-`:prefix)?selected:assignmentDayKey(new Date(year,monthIndex,1));
 function cancelClose(){if(closeTimer.current)clearTimeout(closeTimer.current);}
 function close(){cancelClose();setActive(null);}
 function scheduleClose(){cancelClose();closeTimer.current=setTimeout(()=>setActive(null),120);}
 function show(date:Date,element:HTMLElement){
  cancelClose();const rect=element.getBoundingClientRect(),width=Math.min(350,innerWidth-24),below=innerHeight-rect.bottom-20,above=rect.top-20,onTop=below<230&&above>below,height=Math.min(300,onTop?above:below);
  setActive({key:assignmentDayKey(date),date,left:Math.max(12,Math.min(rect.left+rect.width/2-width/2,innerWidth-width-12)),top:onTop?rect.top-height-10:rect.bottom+10,maxHeight:Math.max(100,height)});
 }
 function go(delta:number){const next=new Date(year,monthIndex+(view==='year'?delta*12:delta),1);setMonth(next);setSelected(assignmentDayKey(next));close();}
 function pick(date:Date){setSelected(assignmentDayKey(date));close();}
 useEffect(()=>()=>{if(closeTimer.current)clearTimeout(closeTimer.current);},[]);
 useEffect(()=>{if(pendingFocus.current){pendingFocus.current=false;root.current?.querySelector<HTMLButtonElement>(`[data-assignment-day="${selected}"]`)?.focus();}},[selected,month,view]);
 useEffect(()=>{
  if(!active)return;
  const dismiss=(e:PointerEvent)=>{if(!popup.current?.contains(e.target as Node)&&!(e.target as Element).closest?.('[data-assignment-day]'))setActive(null);};
  const escape=(e:globalThis.KeyboardEvent)=>{if(e.key==='Escape')setActive(null);};
  const scroll=(e:Event)=>{if(!(e.target instanceof Node)||!popup.current?.contains(e.target))setActive(null);};
  document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',escape);window.addEventListener('resize',scroll);window.addEventListener('scroll',scroll,true);
  return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);window.removeEventListener('resize',scroll);window.removeEventListener('scroll',scroll,true);};
 },[active]);
 function navigate(e:KeyboardEvent<HTMLButtonElement>,date:Date){
  const offsets:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-((date.getDay()+6)%7),End:6-((date.getDay()+6)%7)};
  if(!(e.key in offsets))return;e.preventDefault();const next=new Date(date.getFullYear(),date.getMonth(),date.getDate()+offsets[e.key]);pendingFocus.current=true;setMonth(new Date(next.getFullYear(),next.getMonth(),1));pick(next);
 }
 function dayCell(date:Date|null,index:number,mini=false){
  if(!date)return <span key={`blank-${index}`} className={styles.blank} aria-hidden="true"/>;
  const key=assignmentDayKey(date),assigned=byDay.get(key)??[],scheduled=events.get(key)??[];
  return <button type="button" key={key} className={mini?styles.miniDay:styles.day} data-assignment-day={key} data-level={assignmentLevel(assigned.length)} data-today={key===todayKey||undefined}
   aria-label={`${dateLabel(date)}: ${countLabel(assigned.length)}, ${scheduled.length} ${label('events','notikumi')}`} aria-pressed={selected===key} aria-describedby={active?.key===key?tooltipId:undefined} tabIndex={focusKey===key?0:-1}
   onMouseEnter={e=>{if(assigned.length)show(date,e.currentTarget);}} onMouseLeave={scheduleClose} onFocus={e=>{if(assigned.length)show(date,e.currentTarget);}} onBlur={scheduleClose} onKeyDown={e=>navigate(e,date)} onClick={()=>pick(date)}>
   <span className={styles.number}>{date.getDate()}</span>
   {!mini&&assigned.length>0&&<span className={styles.count}>{assigned.length}<span className={styles.countWord}> {label(assigned.length===1?'task':'tasks','uzd.')}</span></span>}
   {scheduled.length>0&&<span className={styles.eventDot} aria-hidden="true"/>}
  </button>;
 }
 const popupTasks=active?byDay.get(active.key)??[]:[];
 return <section className={styles.calendar} aria-label={label('Planning calendar','Pl\u0101no\u0161anas kalend\u0101rs')} data-no-translate="true">
  <header className={styles.pageHeader}><div><h1>{meetings?label('Meeting calendar','Tikšanās kalendārs'):label('Calendar','Kalend\u0101rs')}</h1><p>{meetings?label('Select a date to see your meetings. Times are shown in your local time zone.','Izvēlieties datumu, lai skatītu tikšanās. Laiks norādīts jūsu vietējā laika joslā.'):label('Task assignments and your wedding schedule.','Pie\u0161\u0137irtie uzdevumi un k\u0101zu grafiks.')}</p></div></header>
  <div className={styles.layout}>
   <div className={styles.board}>
    <header className={styles.toolbar}>
     <div className={styles.navigation}><button type="button" onClick={()=>go(-1)} aria-label={label('Previous period','Iepriek\u0161\u0113jais periods')}><ChevronLeft size={18}/></button><h2 aria-live="polite">{view==='year'?year:month.toLocaleDateString(locale,{month:'long',year:'numeric'})}</h2><button type="button" onClick={()=>go(1)} aria-label={label('Next period','N\u0101kamais periods')}><ChevronRight size={18}/></button></div>
     <div className={styles.controls}><button type="button" className={styles.todayButton} onClick={()=>{setMonth(new Date(today.getFullYear(),today.getMonth(),1));pick(today);}}>{label('Today','\u0160odien')}</button><div className={styles.viewToggle} role="group" aria-label={label('Calendar view','Kalend\u0101ra skats')}>{(['month','year'] as const).map(value=><button type="button" key={value} aria-pressed={view===value} onClick={()=>{setView(value);close();}}>{value==='month'?label('Month','M\u0113nesis'):label('Year','Gads')}</button>)}</div><select aria-label={label('Calendar year','Kalend\u0101ra gads')} value={year} onChange={e=>{const next=new Date(Number(e.target.value),monthIndex,1);setMonth(next);pick(next);}}>{years.map(y=><option key={y}>{y}</option>)}</select></div>
    </header>
    <div ref={root} className={styles.dateArea}>
     {view==='month'?<><div className={styles.weekdays} aria-hidden="true">{Array.from({length:7},(_,i)=><span key={i}><span className={styles.weekdayFull}>{new Date(2026,0,5+i).toLocaleDateString(locale,{weekday:'short'})}</span><span className={styles.weekdayCompact}>{new Date(2026,0,5+i).toLocaleDateString(locale,{weekday:'narrow'})}</span></span>)}</div><div className={styles.monthGrid} aria-label={label('Assignment dates','Pie\u0161\u0137ir\u0161anas datumi')}>{days.map((d,i)=>dayCell(d,i))}</div></>:<div className={styles.yearGrid}>{Array.from({length:12},(_,m)=><section key={m} className={styles.miniMonth}><button type="button" className={styles.monthLink} onClick={()=>{setMonth(new Date(year,m,1));setSelected(assignmentDayKey(new Date(year,m,1)));setView('month');close();}}>{new Date(year,m,1).toLocaleDateString(locale,{month:'long'})}<ChevronRight size={14}/></button><div className={styles.miniGrid}>{assignmentMonthDays(year,m).map((d,i)=>dayCell(d,i,true))}</div></section>)}</div>}
    </div>
    <div className={styles.footer}><span>{!meetings&&`${countLabel(assignmentCount)} | `}{eventCount} {label('scheduled','iepl\u0101noti')}</span>{!meetings&&<div className={styles.legend}><span>{label('Assigned','Pie\u0161\u0137irts')}</span>{[0,1,2,3,4].map(level=><i key={level} data-level={level}/>)}<span className={styles.eventKey}><i/>{label('Event','Notikums')}</span></div>}</div>
   </div>
   <aside className={styles.agenda} aria-label={label('Selected day','Izv\u0113l\u0113t\u0101 diena')} aria-live="polite">
    <header className={styles.agendaHeader}><span className={styles.dateBadge}>{selectedDate.getDate()}</span><div><span>{selectedDate.toLocaleDateString(locale,{weekday:'long'})}</span><h2>{selectedDate.toLocaleDateString(locale,{month:'long',year:'numeric'})}</h2></div></header>
    {!meetings&&<section className={styles.agendaSection}><h3>{label('Task assignments','Pie\u0161\u0137irtie uzdevumi')}<span>{selectedTasks.length}</span></h3>{!selectedTasks.length?<p className={styles.empty}>{label('No tasks assigned on this date.','\u0160aj\u0101 datum\u0101 uzdevumi nav pie\u0161\u0137irti.')}</p>:<ul className={styles.items}>{selectedTasks.map(task=><li key={task.id}><span className={`${styles.itemIcon} ${task.completedAt?styles.complete:''}`}>{task.completedAt?<Check size={15}/>:<Clock3 size={15}/>}</span><div><strong>{task.title}</strong>{task.weddingName&&<p>{task.weddingName}</p>}<small>{label('Assigned','Pie\u0161\u0137irts')} {new Date(task.createdAt).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</small>{task.dueAt&&<small>{label('Due','Termi\u0146\u0161')}: {dateTime(task.dueAt)}</small>}<small className={task.completedAt?styles.done:''}>{task.completedAt?label('Completed','Pabeigts'):label('Pending','Gaida izpildi')}</small></div></li>)}</ul>}</section>}
    <section className={styles.agendaSection}><h3>{meetings?label('Meetings','Tikšanās'):label('Schedule','Grafiks')}<span>{selectedEvents.length}</span></h3>{!selectedEvents.length?<div className={styles.emptySchedule}><CalendarDays size={27}/><p>{meetings?label('No meetings for this day.','Šajā dienā nav tikšanos.'):label('No events or deadlines for this day.','\u0160aj\u0101 dien\u0101 nav notikumu vai termi\u0146u.')}</p></div>:<ul className={styles.items}>{selectedEvents.map(entry=><li key={entry.id}><span className={`${styles.itemIcon} ${styles.eventIcon}`}><CalendarDays size={15}/></span><div><strong>{entry.title}</strong><p>{translateUiText(lang,entry.type)}{entry.wedding&&entry.wedding!==entry.title?` | ${entry.wedding}`:''}</p><small>{entry.allDay?label('All day','Visu dienu'):new Date(entry.at).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</small></div></li>)}</ul>}</section>
   </aside>
  </div>
  {active&&createPortal(<div ref={popup} id={tooltipId} role="tooltip" className={styles.popup} data-no-translate="true" style={{left:active.left,top:active.top,maxHeight:active.maxHeight}} onMouseEnter={cancelClose} onMouseLeave={scheduleClose}><header><strong>{dateLabel(active.date)}</strong><span>{countLabel(popupTasks.length)}</span></header><ul>{popupTasks.map(task=><li key={task.id}><strong>{task.title}</strong>{task.weddingName&&<span>{task.weddingName}</span>}<small>{label('Assigned','Pie\u0161\u0137irts')}: {dateTime(task.createdAt)}</small>{task.dueAt&&<small>{label('Due','Termi\u0146\u0161')}: {dateTime(task.dueAt)}</small>}<small>{task.completedAt?label('Completed','Pabeigts'):label('Pending','Gaida izpildi')}</small></li>)}</ul></div>,document.body)}
 </section>;
}
