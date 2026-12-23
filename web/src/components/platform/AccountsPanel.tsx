'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {Building2,CheckCircle2,ExternalLink,ImageIcon,RefreshCw,Search,Users,X} from 'lucide-react';
import {useLang} from '@/components/LanguageProvider';
import {translateUiText} from '@/lib/platform-i18n';
import styles from './AccountsPanel.module.css';
import { platformApi, type Account, type BillingCycle, type PlanKey } from '@/lib/platform-api';
import { RowMenu, type MenuItem } from './RowMenu';
import { DeleteDialog } from './DeleteDialog';
import { ConfirmDialog } from './ConfirmDialog';

const PLAN_LABELS: Record<PlanKey, string> = {
  memories: 'Memories',
  website:  'Website',
  complete: 'Complete',
};

const PAGE_SIZE = 25;
/** Filtering happens on the loaded rows, so a filtered view loads a bigger page. */
const FILTERED_PAGE_SIZE = 200;

type FilterKey = 'all' | 'trial' | 'paying' | 'suspended';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'trial',     label: 'Trial' },
  { key: 'paying',    label: 'Paying' },
  { key: 'suspended', label: 'Suspended' },
];

function isFilterKey(value: string | null): value is FilterKey {
  return FILTERS.some((f) => f.key === value);
}

function isPlanKey(value: string | null): value is PlanKey {
  return value !== null && Object.hasOwn(PLAN_LABELS, value);
}

type DeleteTarget = { id: string; name: string; slug: string };
type SuspendTarget = { account: Account; suspending: boolean };

/** Customer accounts: who signed up, what they are on, and what we can do about it. */
export function AccountsPanel() {
  const {lang}=useLang(),locale=lang==='lv'?'lv-LV':'en-GB';
  const copy:Record<string,string>={
    'All':'Visi','Trial':'Izm\u0113\u0123in\u0101jums','Paying':'Maks\u0101jo\u0161ie','Suspended':'Aptur\u0113ts','Active':'Akt\u012bvs','Search':'Mekl\u0113t','Clear search':'Not\u012br\u012bt mekl\u0113\u0161anu','Refresh':'Atjaunot','Search by name, slug or email':'Mekl\u0113t p\u0113c v\u0101rda, saites vai e-pasta',
    'Wedding workspaces':'K\u0101zu darbvietas','Workspace':'Darbvieta','Owner':'\u012apa\u0161nieks','Package':'Pakotne','Photos':'Foto','Joined':'Pievienoj\u0101s','Status':'Statuss','Actions':'Darb\u012bbas','Direct signup':'Tie\u0161a re\u0123istr\u0101cija','Not available':'Nav pieejams','Never signed in':'V\u0113l nav pierakst\u012bjies','Last sign-in':'P\u0113d\u0113j\u0101 pierakst\u012b\u0161an\u0101s','No package':'Nav pakotnes','Lifetime access':'M\u016b\u017e\u012bga piek\u013cuve','Expires':'Beidzas','Monthly':'Katru m\u0113nesi','Yearly':'Katru gadu','Free trial':'Bezmaksas izm\u0113\u0123in\u0101jums',
    'No matching accounts':'Nav atbilsto\u0161u kontu','No accounts yet':'V\u0113l nav kontu','Try a different search or status filter.':'Izm\u0113\u0123iniet citu mekl\u0113jumu vai statusa filtru.','Customer workspaces will appear here.':'\u0160eit b\u016bs redzamas klientu darbvietas.','Show all accounts':'R\u0101d\u012bt visus kontus','Load more':'Iel\u0101d\u0113t v\u0113l','Loading...':'Iel\u0101d\u0113...','Retry':'M\u0113\u0123in\u0101t v\u0113lreiz','Something went wrong':'Rad\u0101s k\u013c\u016bda','Status counts reflect loaded accounts.':'Statusu skaits attiecas uz iel\u0101d\u0113tajiem kontiem.',
    'Open workspace':'Atv\u0113rt darbvietu','Grant a package':'Pie\u0161\u0137irt pakotni','Reactivate account':'Atjaunot konta darb\u012bbu','Suspend account':'Aptur\u0113t kontu','Delete account':'Dz\u0113st kontu','Cancel':'Atcelt','Choose a package':'Izv\u0113lieties pakotni','Show every package':'R\u0101d\u012bt visas pakotnes'
  };
  const t=(value:string)=>lang==='lv'?(copy[value]??translateUiText(lang,value)):value;
  const date=(value:string)=>new Date(value).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'});
  const number=(value:number)=>new Intl.NumberFormat(locale).format(value);
  const requestVersion=useRef(0);
  const [appliedSearch,setAppliedSearch]=useState('');
  const [allAccounts, setAllAccounts] = useState<Account[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  // The status and package filters live in the URL, so an overview card can
  // link straight to e.g. /superadmin/accounts?filter=trial or ?plan=memories.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filterParam = searchParams.get('filter');
  const planParam = searchParams.get('plan');
  const filter: FilterKey = isFilterKey(filterParam) ? filterParam : 'all';
  const plan: PlanKey | null = isPlanKey(planParam) ? planParam : null;
  const narrowed = filter !== 'all' || plan !== null;
  const setView = useCallback((nextFilter: FilterKey, nextPlan: PlanKey | null) => {
    const params = new URLSearchParams();
    if (nextFilter !== 'all') params.set('filter', nextFilter);
    if (nextPlan) params.set('plan', nextPlan);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname]);
  const setFilter = (next: FilterKey) => setView(next, plan);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<SuspendTarget | null>(null);
  const [grantTarget, setGrantTarget] = useState<Account | null>(null);

  const load = useCallback(async (term?: string, append = false) => {
    const version=++requestVersion.current;
    if (!append) setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await platformApi.adminAccounts({
        search: term,
        limit: narrowed ? FILTERED_PAGE_SIZE : PAGE_SIZE,
        offset: append ? allAccounts.length : 0,
      });
      if(version!==requestVersion.current)return;
      setAllAccounts((prev) => append ? [...new Map([...prev, ...page.rows].map(row=>[row.id,row])).values()] : page.rows);
      setAppliedSearch(term?.trim()??'');
      setTotal(page.total);
      setError('');
    } catch (err) {
      if(version===requestVersion.current)setError(err instanceof Error ? err.message : 'Could not load accounts');
    } finally {
      if(version===requestVersion.current){setLoading(false);setLoadingMore(false);}
    }
  }, [allAccounts.length, narrowed]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); return()=>{requestVersion.current++;}; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Package filter first (same rule as the overview: an active plan of that key).
  const planAccounts = plan
    ? allAccounts.filter((a) => a.plan?.key === plan && a.plan.status === 'active')
    : allAccounts;

  // Client-side status filter on the loaded set.
  const rows = useMemo(() => {
    if (filter === 'all') return planAccounts;
    if (filter === 'suspended') return planAccounts.filter((a) => a.status === 'suspended');
    if (filter === 'trial') return planAccounts.filter((a) => a.plan?.isTrial);
    if (filter === 'paying') return planAccounts.filter((a) => a.plan && !a.plan.isTrial && a.status === 'active');
    return planAccounts;
  }, [planAccounts, filter]);

  // Counts per chip.
  const counts = useMemo(() => ({
    all:       planAccounts.length,
    trial:     planAccounts.filter((a) => a.plan?.isTrial).length,
    paying:    planAccounts.filter((a) => a.plan && !a.plan.isTrial && a.status === 'active').length,
    suspended: planAccounts.filter((a) => a.status === 'suspended').length,
  }), [planAccounts]);

  async function run(id: string, action: () => Promise<unknown>) {
    if(busyId)return;
    setBusyId(id);
    try {
      await action();
      await load(appliedSearch || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That action failed');
    } finally {
      setBusyId(null);
    }
  }

  function confirmSuspend() {
    if (!suspendTarget) return;
    const { account, suspending } = suspendTarget;
    setSuspendTarget(null);
    void run(account.id, () =>
      platformApi.adminSetAccountStatus(account.id, suspending ? 'suspended' : 'active'),
    );
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeleteTarget(null);
    void run(id, () => platformApi.adminDeleteAccount(id));
  }

  function menuFor(account: Account): MenuItem[] {
    const isSuspended = account.status === 'suspended';
    return [
      {
        kind: 'item',
        label: t('Open workspace'),
        href: `/s/${encodeURIComponent(account.slug)}`,
      },
      {
        kind: 'item',
        label: t('Grant a package'),
        onClick: () => setGrantTarget(account),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        label: isSuspended ? t('Reactivate account') : t('Suspend account'),
        danger: !isSuspended,
        onClick: () => setSuspendTarget({ account, suspending: !isSuspended }),
      },
      {
        kind: 'item',
        label: t('Delete account'),
        danger: true,
        onClick: () => setDeleteTarget({ id: account.id, name: account.name, slug: account.slug }),
      },
    ];
  }

  return (
    <section className={styles.accounts} aria-label={t('Wedding workspaces')} data-no-translate="true">
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label={t('Status')}>
          {FILTERS.map(f=><button type="button" key={f.key} aria-pressed={filter===f.key} onClick={()=>setFilter(f.key)}>{t(f.label)}<span>{loading?'--':number(counts[f.key])}</span></button>)}
          {plan&&<button type="button" aria-pressed="true" title={t('Show every package')} onClick={()=>setView(filter,null)}>{t('Package')}: {t(PLAN_LABELS[plan])}<X size={13} aria-hidden="true"/></button>}
        </div>
        <div className={styles.searchActions}>
          <form className={styles.searchForm} onSubmit={e=>{e.preventDefault();void load(search.trim()||undefined);}}>
            <label className={styles.searchField}><Search size={17} aria-hidden="true"/><input type="search" aria-label={t('Search by name, slug or email')} placeholder={t('Search by name, slug or email')} value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button type="button" className={styles.clearSearch} aria-label={t('Clear search')} onClick={()=>{setSearch('');void load();}}><X size={14}/></button>}</label>
            <button type="submit" className={styles.searchButton} disabled={loading}>{t('Search')}</button>
          </form>
          <button type="button" className={styles.refresh} disabled={loading||loadingMore} title={t('Refresh')} aria-label={t('Refresh')} onClick={()=>void load(appliedSearch||undefined)}><RefreshCw size={16}/></button>
        </div>
      </div>
      {error&&<div className={styles.error} role="alert"><div><strong>{t('Something went wrong')}</strong><p>{translateUiText(lang,error)}</p></div><button type="button" className={styles.searchButton} onClick={()=>void load(appliedSearch||undefined)}>{t('Retry')}</button></div>}
      <div className={styles.panel} aria-busy={loading}>
        <div className={styles.panelHeading}><div><Users size={18}/><h2>{t('Wedding workspaces')}</h2><span>{loading?'--':number(total)}</span></div>{appliedSearch&&<small>{lang==='lv'?`Mekl\u0113jums: ${appliedSearch}`:`Results for: ${appliedSearch}`}</small>}</div>
        {loading||rows.length>0?<div className={styles.tableWrap}><table className={styles.table}><caption className={styles.srOnly}>{t('Wedding workspaces')}</caption><thead><tr><th scope="col">{t('Workspace')}</th><th scope="col">{t('Owner')}</th><th scope="col">{t('Package')}</th><th scope="col" className={styles.numeric}>{t('Photos')}</th><th scope="col">{t('Joined')}</th><th scope="col">{t('Status')}</th><th scope="col"><span className={styles.srOnly}>{t('Actions')}</span></th></tr></thead><tbody>
          {loading?Array.from({length:3},(_,i)=><tr key={i} className={styles.skeletonRow}>{Array.from({length:7},(_,j)=><td key={j}><span className={styles.skeleton}/></td>)}</tr>):rows.map(account=><tr key={account.id} data-account-id={account.id}>
            <td className={styles.workspaceCell}><div className={styles.workspace}><span className={styles.avatar} aria-hidden="true">{account.name.split(/\s+/).filter(part=>part!=='&').map(part=>part[0]).slice(0,2).join('').toUpperCase()}</span><div><a href={`/s/${encodeURIComponent(account.slug)}`} target="_blank" rel="noopener noreferrer" title={t('Open workspace')} className={styles.workspaceName}>{account.name}<ExternalLink size={12}/></a><span className={styles.slug}>/{account.slug}</span><span className={styles.organization}>{account.organization?<Building2 size={11}/>:<Users size={11}/>}<span>{account.organization?.name??t('Direct signup')}</span></span></div></div></td>
            <td data-label={t('Owner')} className={styles.ownerCell}>{account.owner?<div className={styles.owner}><strong>{account.owner.fullName}</strong><a href={`mailto:${account.owner.email}`}>{account.owner.email}</a><small>{account.owner.lastLoginAt?`${t('Last sign-in')}: ${date(account.owner.lastLoginAt)}`:t('Never signed in')}</small></div>:<span className={styles.muted}>{t('Not available')}</span>}</td>
            <td data-label={t('Package')} className={styles.packageCell}>{account.plan?<div className={styles.package}><span className={styles.planBadge} data-trial={account.plan.isTrial||undefined}>{t(PLAN_LABELS[account.plan.key])}</span><small>{account.plan.isTrial?t('Free trial'):account.plan.billingCycle==='lifetime'?t('Lifetime access'):t(account.plan.billingCycle==='yearly'?'Yearly':'Monthly')}</small>{account.plan.expiresAt&&<small>{t('Expires')} {date(account.plan.expiresAt)}</small>}</div>:<span className={styles.muted}>{t('No package')}</span>}</td>
            <td data-label={t('Photos')} className={`${styles.numeric} ${styles.photosCell}`}><span className={styles.photos}><ImageIcon size={13}/>{number(account.memories)}</span></td>
            <td data-label={t('Joined')} className={styles.joinedCell}><time dateTime={account.createdAt}>{date(account.createdAt)}</time></td>
            <td data-label={t('Status')} className={styles.statusCell}><span className={styles.status} data-status={account.status}>{account.status==='active'?<CheckCircle2 size={12}/>:<span className={styles.statusDot}/>} {t(account.status==='active'?'Active':'Suspended')}</span></td>
            <td className={styles.actionsCell}><fieldset className={styles.actionFieldset} disabled={busyId!==null}><RowMenu label={lang==='lv'?`Darb\u012bbas: ${account.name}`:`Actions for ${account.name}`} items={menuFor(account)}/></fieldset></td>
          </tr>)}
        </tbody></table></div>:<div className={styles.empty}><span><Users size={27}/></span><h3>{t(appliedSearch||narrowed?'No matching accounts':'No accounts yet')}</h3><p>{t(appliedSearch||narrowed?'Try a different search or status filter.':'Customer workspaces will appear here.')}</p>{(appliedSearch||narrowed)&&<button type="button" className={styles.searchButton} onClick={()=>{setView('all',null);setSearch('');void load();}}>{t('Show all accounts')}</button>}</div>}
        {!loading&&allAccounts.length>0&&<div className={styles.pagination}><div><span>{lang==='lv'?`Redzami ${number(rows.length)} no ${number(allAccounts.length)} iel\u0101d\u0113tajiem kontiem`:`Showing ${number(rows.length)} of ${number(allAccounts.length)} loaded accounts`}</span>{allAccounts.length<total&&<small>{t('Status counts reflect loaded accounts.')} {lang==='lv'?`Kop\u0101: ${number(total)}`:`Total: ${number(total)}`}</small>}</div>{allAccounts.length<total&&<button type="button" className={styles.loadMore} onClick={()=>void load(appliedSearch||undefined,true)} disabled={loadingMore}>{t(loadingMore?'Loading...':'Load more')}</button>}</div>}
      </div>
      {/* Grant package inline picker */}
      {grantTarget && (
        <GrantPicker
          account={grantTarget}
          onGrant={(planKey, cycle) => {
            setGrantTarget(null);
            void run(grantTarget.id, () => platformApi.adminGrantPlan(grantTarget.id, planKey, cycle));
          }}
          onCancel={() => setGrantTarget(null)}
          busy={busyId === grantTarget.id}
        />
      )}

      {/* Suspend / reactivate dialog */}
      {suspendTarget && (
        <ConfirmDialog
          title={suspendTarget.suspending
            ? `Suspend "${suspendTarget.account.name}"?`
            : `Reactivate "${suspendTarget.account.name}"?`}
          body={suspendTarget.suspending ? (
            <p>
              The workspace goes offline immediately. The owner and any guests will see a
              &ldquo;This site is temporarily unavailable&rdquo; message. Nothing is deleted.
              You can reactivate it at any time.
            </p>
          ) : (
            <p>The workspace will come back online and the owner will regain access.</p>
          )}
          confirmLabel={suspendTarget.suspending ? 'Suspend' : 'Reactivate'}
          danger={suspendTarget.suspending}
          onConfirm={confirmSuspend}
          onCancel={() => setSuspendTarget(null)}
          busy={busyId === suspendTarget.account.id}
        />
      )}

      {/* Delete dialog — requires typing the slug */}
      {deleteTarget && (
        <DeleteDialog
          workspaceName={deleteTarget.name}
          workspaceSlug={deleteTarget.slug}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
          busy={busyId === deleteTarget.id}
        />
      )}
    </section>
  );
}

// ---- Grant package picker ------------------------------------------------

const GRANT_OPTIONS: { planKey: PlanKey; cycle: BillingCycle; label: string }[] = [
  { planKey: 'memories', cycle: 'yearly',   label: 'Memories · Yearly' },
  { planKey: 'website',  cycle: 'yearly',   label: 'Website · Yearly' },
  { planKey: 'complete', cycle: 'yearly',   label: 'Complete · Yearly' },
  { planKey: 'complete', cycle: 'lifetime', label: 'Complete · Lifetime' },
];

function GrantPicker({account,onGrant,onCancel,busy}:{account:Account;onGrant:(planKey:PlanKey,cycle:BillingCycle)=>void;onCancel:()=>void;busy:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),{lang}=useLang();
 useEffect(()=>{const element=dialog.current,overflow=document.body.style.overflow;element?.showModal();document.body.style.overflow='hidden';return()=>{element?.close();document.body.style.overflow=overflow;};},[]);
 const t=(en:string,lv:string)=>lang==='lv'?lv:en;
 return <dialog ref={dialog} className={styles.grantDialog} aria-labelledby="account-grant-title" onCancel={e=>{e.preventDefault();if(!busy)onCancel();}} onClick={e=>{if(e.target!==e.currentTarget||busy)return;const rect=e.currentTarget.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)onCancel();}}>
  <header><div><h2 id="account-grant-title">{t('Grant a package','Pie\u0161\u0137irt pakotni')}</h2><p>{account.name}</p></div><button type="button" aria-label={t('Close','Aizv\u0113rt')} onClick={onCancel} disabled={busy}><X size={18}/></button></header>
  <div className={styles.grantOptions}>{GRANT_OPTIONS.map(option=><button type="button" key={`${option.planKey}:${option.cycle}`} disabled={busy} onClick={()=>onGrant(option.planKey,option.cycle)}><span>{translateUiText(lang,PLAN_LABELS[option.planKey])}</span><small>{option.cycle==='lifetime'?t('Lifetime','Uz m\u016b\u017eu'):t('Yearly','Katru gadu')}</small><span aria-hidden="true">+</span></button>)}</div>
  <div className={styles.grantActions}><button type="button" className={styles.loadMore} disabled={busy} onClick={onCancel}>{t('Cancel','Atcelt')}</button></div>
 </dialog>;
}
