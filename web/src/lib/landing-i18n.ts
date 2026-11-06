// Copy for the marketing landing page only. It keeps its own cookie so the
// landing page can open in Latvian by default without changing the language
// of the wedding sites, which still follow `wedding_lang` (see i18n.ts).

import type { Lang } from './i18n';

export const LANDING_LANG_COOKIE = 'landing_lang';
export const LANDING_DEFAULT_LANG: Lang = 'lv';

const en = {
  nav: {
    home: 'Home',
    story: 'Our Story',
    packages: 'Packages',
    gallery: 'Gallery',
    how: 'How It Works',
    faq: 'FAQ',
    sections: 'Sections',
    open: 'Open navigation',
    close: 'Close navigation',
    signIn: 'Sign In',
    openDashboard: 'Open Dashboard',
    language: 'Language',
  },
  store: {
    downloadOn: 'Download on the',
    appStore: 'App Store',
    getItOn: 'Get it on',
    googlePlay: 'Google Play',
  },
  hero: {
    eyebrow: 'A SMARTER WAY TO PLAN EXTRAORDINARY WEDDINGS',
    title1: 'Your special day.',
    title2: 'Everything you',
    titleEm: 'dream of,',
    title3: 'all in one place.',
    description: 'The complete planning platform for wedding organisers — designed to help you create exceptional weddings, manage every detail and bring your clients’ visions to life.',
    watch: 'Watch how it works',
    phonesAlt: 'The Wedding Memories app open on two phones, among roses and gold rings',
    note: ['Real', 'Moments', 'Always', 'With You'],
  },
  cta: {
    openYourDashboard: 'Open your dashboard',
    startFree: 'Start your free 2 days',
    dashboard: 'Dashboard',
    signIn: 'Sign in',
  },
  features: [
    { title: 'Every little moment', sub: 'Photos, videos & heartfelt wishes' },
    { title: 'Made for your story', sub: 'Your own beautiful wedding space' },
    { title: 'Simple for everyone', sub: 'No app needed for guests' },
    { title: 'Private & secure', sub: 'Only shared with your people' },
  ],
  featuresLabel: 'Features',
  story: {
    eyebrow: 'Our story',
    title1: 'Memories that',
    title2: 'last forever.',
    description: 'Our story began with our own wedding.',
    paragraphs: [
      'Our story began with our own wedding.',
      'When we got married in July 2026, we wanted the journey leading up to our special day to feel just as beautiful as the day itself. We wanted everything organised in one place, every detail under control, and the freedom to enjoy the experience without feeling overwhelmed by everything that needed to be done.',
      'So, we built our own wedding website and app to make that possible.',
      'From sharing your guest posts and capturing beautiful photos to creating unforgettable memories, inviting your loved ones, and planning every detail of your big day — everything you need for your dream wedding is right at your fingertips.',
      'That experience inspired us to create something more.',
      "We realised that wedding organisers deserve tools that make their work easier, help them stay organised and give them more freedom to focus on their creativity. We envisioned a platform where ideas could become plans, every detail could come together seamlessly, and wedding organisers could bring each couple's unique vision to life.",
      'But we also knew that our vision had to go beyond the wedding day itself.',
      'A wedding is made up of thousands of little moments — the happy tears, the laughter, the heartfelt promises and the memories shared with the people we love. The day may pass, but its meaning stays with us forever.',
      'We believe these moments deserve a special place to live on.',
      "That's why our platform brings together the journey of creating a beautiful wedding and the joy of preserving its memories. A place where wedding organisers can create extraordinary celebrations, and couples can return to their precious memories, relive the emotions and revisit the moments that made their day uniquely theirs — for a lifetime.",
      'What began as a solution for our own wedding has grown into a vision to make wedding planning more enjoyable, celebrations more extraordinary, and memories everlasting.',
      'Because we believe that planning a wedding should be a beautiful journey, every love story deserves an unforgettable celebration, and the memories created along the way should never be forgotten.',
    ],
    /** Shown above the "From sharing your guest posts…" paragraph (paragraphs[3]). */
    featureHeading: 'Your Wedding, Your Memories, All in One Place. ❤️',
    /** Shown below that same paragraph. The no-break spaces keep each emoji on its word's line. */
    featureClosing: 'Plan effortlessly. Celebrate beautifully. Cherish forever. 💍',
    tagline: 'We help create the magic. You keep the memories. Forever.',
    button: 'See how it works',
    readMore: 'Read more',
    readLess: 'Read less',
    caption: 'July 2026 • Forever & Always',
  },
  gallery: {
    eyebrow: 'Our gallery',
    title1: 'Moments that',
    title2: 'last forever.',
    description: 'The happy tears, the little details, the last dance. A place for every perspective of your beautiful day.',
    button: 'Explore the moments',
    more: 'More beautiful moments',
  },
  memories: {
    eyebrow: 'Every picture, a little story',
    title: 'All the moments. All the love.',
    description: 'The big celebrations and the little in-between moments, brought together.',
    label: 'Wedding memories photo slideshow',
    captions: ['Just the two of you', 'The just-married feeling', 'A moment to remember', 'The little details', 'Your favourite people', 'One more dance', 'An evening full of love', 'A little piece of forever'],
  },
  packages: {
    eyebrow: 'Our packages',
    title: 'Packages for every love story.',
    description: 'Choose the perfect home for your wedding and your memories.',
    billingPeriod: 'Billing period',
    monthly: 'Monthly',
    yearly: 'Yearly',
    lifetime: 'One-off',
    perMonth: '/month',
    perYear: '/year',
    once: 'once',
    save: (percent: number) => `Save ${percent}% vs monthly`,
    loadError: 'Packages could not be loaded. Please refresh.',
    mostChosen: 'Most chosen',
    notAvailableAs: (cycle: string) => `Not available as a ${cycle} plan`,
    unlimitedEvents: 'Unlimited events',
    storageTbc: 'Storage allowance to be confirmed',
    storage: (gb: number) => `${gb} GB storage per wedding`,
    freeDays: '2 days free',
    choose: 'Choose this package',
    notAvailable: 'Not available',
  },
  how: {
    eyebrow: 'Beautifully simple',
    title: 'From your day, to forever.',
    description: 'A few little steps. A lifetime of memories.',
    steps: [
      { title: 'Create your event', body: 'Set up your wedding in minutes and get your unique invitation code.' },
      { title: 'Invite your people', body: 'Share your link or QR code with the people who make your day special.' },
      { title: 'Collect the moments', body: 'Guests add photos, videos and messages from any phone.' },
      { title: 'Relive it all', body: 'Return to your private gallery and download your favourite memories.' },
    ],
  },
  faq: {
    eyebrow: 'A little reassurance',
    title1: 'Good questions.',
    title2: 'Simple answers.',
    description: 'A few things you might be wondering before your big day.',
    items: [
      { q: 'Do guests need to install anything?', a: 'No. They open the link, type the four-digit code from your invitation, and they are in — on any phone, in any browser.' },
      { q: 'Who can see our photos?', a: 'Only people with your code. Nothing is public, nothing is indexed by search engines, and the code never opens your dashboard.' },
      { q: 'Can we download everything afterwards?', a: 'Yes — every photo and video at full quality, whenever you like. The memories outlast the wedding and they stay yours.' },
      { q: 'What if we change our minds about a package?', a: 'Change or cancel at any time from your dashboard. You are charged the new rate from the moment it starts.' },
      { q: 'We organise weddings for a living — can we run several?', a: 'Yes. An organiser account keeps every client’s wedding in one console, each with its own site, code and package.' },
      { q: 'Is there a free trial?', a: 'Two days with everything switched on, and no card asked for. Build the whole site before you decide.' },
    ],
  },
  closing: {
    title1: 'Your day deserves',
    title2: 'to be remembered.',
    description1: 'Create a private gallery and bring every perspective together',
    description2: 'in one beautiful place.',
    button: 'Explore the gallery',
  },
  footer: {
    topline: 'A little planning. A lifetime of memories.',
    tagline: 'Your story, beautifully together.',
    title1: 'Your moments.',
    title2: 'Forever together.',
    description: 'A beautiful home for your wedding day and every little memory that makes it yours.',
    explore: 'Explore',
    ourStory: 'Our story',
    theGallery: 'The gallery',
    ourPackages: 'Our packages',
    howItWorks: 'How it works',
    yourSpace: 'Your space',
    createWedding: 'Create your wedding',
    qa: 'Questions & answers',
    keepsake1: 'One beautiful day.',
    keepsake2: 'So many ways to remember.',
    private: 'Your celebration. Your private space.',
    signoff: 'Made with love, for your kind of forever.',
    backToTop: 'Back to top',
    rights: 'All rights reserved.',
    terms: 'Terms & conditions',
    guidelines: 'Community guidelines',
  },
};

export type LandingCopy = typeof en;

const lv: LandingCopy = {
  nav: {
    home: 'Sākums',
    story: 'Mūsu stāsts',
    packages: 'Paketes',
    gallery: 'Galerija',
    how: 'Kā tas darbojas',
    faq: 'BUJ',
    sections: 'Sadaļas',
    open: 'Atvērt navigāciju',
    close: 'Aizvērt navigāciju',
    signIn: 'Pieteikties',
    openDashboard: 'Atvērt paneli',
    language: 'Valoda',
  },
  store: {
    downloadOn: 'Lejupielādē',
    appStore: 'App Store',
    getItOn: 'Pieejams',
    googlePlay: 'Google Play',
  },
  hero: {
    eyebrow: 'GUDRĀKS VEIDS PLĀNOT IZCILAS KĀZAS',
    title1: 'Jūsu īpašā diena.',
    title2: 'Viss, par ko',
    titleEm: 'sapņojat,',
    title3: 'vienuviet.',
    description: 'Pilnīga plānošanas platforma kāzu organizatoriem — radīta, lai palīdzētu jums veidot izcilas kāzas, pārvaldīt katru detaļu un īstenot jūsu klientu ieceres.',
    watch: 'Skatīt, kā tas darbojas',
    phonesAlt: 'Kāzu atmiņu lietotne atvērta divos tālruņos starp rozēm un zelta gredzeniem',
    note: ['Īsti', 'mirkļi', 'vienmēr', 'ar jums'],
  },
  cta: {
    openYourDashboard: 'Atvērt savu paneli',
    startFree: 'Sākt 2 bezmaksas dienas',
    dashboard: 'Panelis',
    signIn: 'Pieteikties',
  },
  features: [
    { title: 'Katrs mazais mirklis', sub: 'Foto, video un sirsnīgi novēlējumi' },
    { title: 'Radīts jūsu stāstam', sub: 'Jūsu pašu skaistā kāzu telpa' },
    { title: 'Vienkārši ikvienam', sub: 'Viesiem nav vajadzīga lietotne' },
    { title: 'Privāti un droši', sub: 'Tikai jūsu tuvākajiem' },
  ],
  featuresLabel: 'Iespējas',
  story: {
    eyebrow: 'Mūsu stāsts',
    title1: 'Atmiņas, kas',
    title2: 'paliek uz mūžu.',
    description: 'Mūsu stāsts sākās ar mūsu pašu kāzām.',
    paragraphs: [
      'Mūsu stāsts sākās ar mūsu pašu kāzām.',
      'Kad mēs apprecējāmies 2026. gada jūlijā, mēs vēlējāmies, lai ceļš līdz mūsu īpašajai dienai būtu tikpat skaists kā pati diena. Mēs vēlējāmies visu organizēt vienuviet, katru detaļu paturēt kontrolē un brīvību baudīt šo pieredzi bez satraukuma par darāmajiem darbiem.',
      'Tāpēc mēs izveidojām savu kāzu mājaslapu un lietotni, lai to padarītu iespējamu.',
      'No viesu ierakstu kopīgošanas un skaistu fotogrāfiju tveršanas līdz neaizmirstamu atmiņu radīšanai, tuvinieku ielūgšanai un katras jūsu lielās dienas detaļas plānošanai — viss, kas nepieciešams jūsu sapņu kāzām, ir pa rokai.',
      'Šī pieredze mūs iedvesmoja radīt ko vairāk.',
      'Mēs sapratām, ka kāzu organizatori ir pelnījuši rīkus, kas atvieglo viņu darbu, palīdz saglabāt kārtību un sniedz lielāku brīvību radošumam. Mēs iztēlojāmies platformu, kurā idejas kļūst par plāniem, katra detaļa saplūst vienotā veselumā un organizatori var iedzīvināt katra pāra unikālo vīziju.',
      'Taču mēs zinājām arī to, ka mūsu vīzijai jāsniedzas tālāk par pašu kāzu dienu.',
      'Kāzas sastāv no tūkstošiem mazu mirkļu — laimes asarām, smiekliem, sirsnīgiem solījumiem un atmiņām, kurās dalāmies ar mīļotajiem cilvēkiem. Diena paiet, bet tās nozīme paliek ar mums mūžīgi.',
      'Mēs ticam, ka šie mirkļi ir pelnījuši īpašu vietu, kur dzīvot tālāk.',
      'Tāpēc mūsu platforma apvieno skaistu kāzu radīšanas ceļu ar atmiņu saglabāšanas prieku. Vieta, kur kāzu organizatori var radīt neaizmirstamas svinības, un pāri var atgriezties pie savām dārgajām atmiņām, atkal izjust tā brīža emocijas un no jauna izdzīvot mirkļus, kas padarīja viņu dienu unikālu, — visa mūža garumā.',
      'Tas, kas sākās kā risinājums mūsu pašu kāzām, ir izaudzis par vīziju padarīt kāzu plānošanu patīkamāku, svinības — neaizmirstamākas un atmiņas — mūžīgas.',
      'Jo mēs ticam, ka kāzu plānošanai jābūt skaistam ceļojumam, katrs mīlas stāsts ir pelnījis neaizmirstamas svinības, un ceļā radītās atmiņas nekad nedrīkst aizmirst.',
    ],
    featureHeading: 'Jūsu kāzas, jūsu atmiņas — viss vienuviet. ❤️',
    featureClosing: 'Plānojiet viegli. Sviniet skaisti. Lolojiet mūžīgi. 💍',
    tagline: 'Mēs palīdzam radīt maģiju. Jūs saglabājat atmiņas. Mūžīgi.',
    button: 'Skatīt, kā tas darbojas',
    readMore: 'Lasīt vairāk',
    readLess: 'Rādīt mazāk',
    caption: '2026. gada jūlijs • Mūžīgi',
  },
  gallery: {
    eyebrow: 'Mūsu galerija',
    title1: 'Mirkļi, kas',
    title2: 'paliek uz mūžu.',
    description: 'Laimes asaras, mazās detaļas, pēdējā deja. Vieta ikvienam skatījumam uz jūsu skaisto dienu.',
    button: 'Apskatīt mirkļus',
    more: 'Vairāk skaistu mirkļu',
  },
  memories: {
    eyebrow: 'Katra bilde — mazs stāsts',
    title: 'Visi mirkļi. Visa mīlestība.',
    description: 'Lielās svinības un mazie mirkļi starp tām — vienuviet.',
    label: 'Kāzu atmiņu foto slaidrāde',
    captions: ['Tikai jūs divi', 'Tikko apprecējušies', 'Mirklis, ko atcerēties', 'Mazās detaļas', 'Jūsu mīļākie cilvēki', 'Vēl viena deja', 'Mīlestības pilns vakars', 'Mazs mūžības gabaliņš'],
  },
  packages: {
    eyebrow: 'Mūsu paketes',
    title: 'Paketes ikvienam mīlas stāstam.',
    description: 'Izvēlieties ideālo mājvietu savām kāzām un atmiņām.',
    billingPeriod: 'Norēķinu periods',
    monthly: 'Mēneša',
    yearly: 'Gada',
    lifetime: 'Vienreizēja',
    perMonth: '/mēnesī',
    perYear: '/gadā',
    once: 'vienreiz',
    save: (percent: number) => `Ietaupiet ${percent}% salīdzinot ar mēneša maksu`,
    loadError: 'Paketes neizdevās ielādēt. Lūdzu, atsvaidziniet lapu.',
    mostChosen: 'Populārākā',
    notAvailableAs: () => 'Šim periodam nav pieejama',
    unlimitedEvents: 'Neierobežoti pasākumi',
    storageTbc: 'Krātuves apjoms tiks precizēts',
    storage: (gb: number) => `${gb} GB krātuve katrām kāzām`,
    freeDays: '2 dienas bez maksas',
    choose: 'Izvēlēties šo paketi',
    notAvailable: 'Nav pieejama',
  },
  how: {
    eyebrow: 'Skaisti vienkārši',
    title: 'No jūsu dienas — līdz mūžībai.',
    description: 'Daži mazi soļi. Atmiņas visam mūžam.',
    steps: [
      { title: 'Izveidojiet pasākumu', body: 'Iestatiet savas kāzas dažās minūtēs un saņemiet unikālu ielūguma kodu.' },
      { title: 'Uzaiciniet savējos', body: 'Kopīgojiet saiti vai QR kodu ar cilvēkiem, kas padara jūsu dienu īpašu.' },
      { title: 'Savāciet mirkļus', body: 'Viesi pievieno foto, video un ziņas no jebkura tālruņa.' },
      { title: 'Izdzīvojiet to vēlreiz', body: 'Atgriezieties savā privātajā galerijā un lejupielādējiet mīļākās atmiņas.' },
    ],
  },
  faq: {
    eyebrow: 'Mazliet pārliecības',
    title1: 'Labi jautājumi.',
    title2: 'Vienkāršas atbildes.',
    description: 'Dažas lietas, par kurām jūs varētu domāt pirms savas lielās dienas.',
    items: [
      { q: 'Vai viesiem kaut kas jāinstalē?', a: 'Nē. Viņi atver saiti, ievada četrciparu kodu no jūsu ielūguma un ir iekšā — jebkurā tālrunī, jebkurā pārlūkā.' },
      { q: 'Kas var redzēt mūsu fotogrāfijas?', a: 'Tikai cilvēki ar jūsu kodu. Nekas nav publisks, meklētājprogrammas neko neindeksē, un kods nekad neatver jūsu paneli.' },
      { q: 'Vai pēc tam varam visu lejupielādēt?', a: 'Jā — katru foto un video pilnā kvalitātē, kad vien vēlaties. Atmiņas paliek ilgāk par kāzām, un tās paliek jūsu.' },
      { q: 'Ko darīt, ja pārdomājam par paketi?', a: 'Mainiet vai atceliet jebkurā laikā savā panelī. Jaunā cena tiek piemērota no brīža, kad tā stājas spēkā.' },
      { q: 'Mēs profesionāli rīkojam kāzas — vai varam vadīt vairākas?', a: 'Jā. Organizatora konts glabā katra klienta kāzas vienā konsolē, katrai ar savu lapu, kodu un paketi.' },
      { q: 'Vai ir bezmaksas izmēģinājums?', a: 'Divas dienas ar visām iespējām, bez kartes. Izveidojiet visu lapu, pirms pieņemat lēmumu.' },
    ],
  },
  closing: {
    title1: 'Jūsu diena ir pelnījusi',
    title2: 'palikt atmiņā.',
    description1: 'Izveidojiet privātu galeriju un apvienojiet visus skatījumus',
    description2: 'vienā skaistā vietā.',
    button: 'Apskatīt galeriju',
  },
  footer: {
    topline: 'Mazliet plānošanas. Atmiņas visam mūžam.',
    tagline: 'Jūsu stāsts — skaisti kopā.',
    title1: 'Jūsu mirkļi.',
    title2: 'Kopā uz mūžu.',
    description: 'Skaista mājvieta jūsu kāzu dienai un katrai mazajai atmiņai, kas to padara par jūsējo.',
    explore: 'Izpētīt',
    ourStory: 'Mūsu stāsts',
    theGallery: 'Galerija',
    ourPackages: 'Mūsu paketes',
    howItWorks: 'Kā tas darbojas',
    yourSpace: 'Jūsu telpa',
    createWedding: 'Izveidot savas kāzas',
    qa: 'Jautājumi un atbildes',
    keepsake1: 'Viena skaista diena.',
    keepsake2: 'Tik daudz veidu, kā atcerēties.',
    private: 'Jūsu svinības. Jūsu privātā telpa.',
    signoff: 'Radīts ar mīlestību — jūsu mūžībai.',
    backToTop: 'Uz augšu',
    rights: 'Visas tiesības aizsargātas.',
    terms: 'Noteikumi un nosacījumi',
    guidelines: 'Kopienas vadlīnijas',
  },
};

export const LANDING_COPY: Record<Lang, LandingCopy> = { en, lv };

// ---- Super admin edits ------------------------------------------------------
// The text above is what the product ships with. A super admin can replace any
// piece of it from the console; only the changed fields are stored, keyed by
// their path (`hero.title1`, `faq.items.2.a`). A field with no change shows the
// shipped text, so restoring the original is simply removing the change.

/** Text with a number or word filled in at runtime; edited with a {placeholder}. */
const TEMPLATE_PARAMS: Record<string, string> = {
  'packages.save': 'percent',
  'packages.notAvailableAs': 'cycle',
  'packages.storage': 'gb',
};

export type LandingField = {
  /** Path into the copy, e.g. `hero.title1`. */
  key: string;
  /** The shipped text; for templates, with its {placeholder}. */
  value: string;
  /** For templates, the placeholder the text must keep, e.g. `{percent}`. */
  placeholder?: string;
};

/** Every editable piece of text in `copy`, in page order. */
export function landingFields(copy: LandingCopy): LandingField[] {
  const fields: LandingField[] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') fields.push({ key: path, value });
    else if (typeof value === 'function') {
      const param = TEMPLATE_PARAMS[path];
      if (!param) return;
      const placeholder = `{${param}}`;
      fields.push({ key: path, value: String((value as (arg: string) => string)(placeholder)), placeholder });
    } else if (Array.isArray(value)) value.forEach((item, index) => walk(item, `${path}.${index}`));
    else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) walk(item, path ? `${path}.${key}` : key);
    }
  };
  walk(copy, '');
  return fields;
}

/**
 * `copy` with the super admin's changes applied. Unknown paths, wrong types
 * and empty text are ignored, so a stale or bad change can never break the
 * page; it just shows the shipped text.
 */
export function applyLandingOverrides(copy: LandingCopy, overrides?: Record<string, string> | null): LandingCopy {
  if (!overrides || !Object.keys(overrides).length) return copy;
  const clone = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(clone)
      : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]))
        : value;
  const result = clone(copy) as Record<string, unknown>;
  for (const [path, text] of Object.entries(overrides)) {
    if (typeof text !== 'string' || !text.trim()) continue;
    const parts = path.split('.');
    let parent: Record<string, unknown> | unknown[] | undefined = result;
    for (const part of parts.slice(0, -1)) {
      const next: unknown = (parent as Record<string, unknown>)[part];
      parent = next && typeof next === 'object' ? (next as Record<string, unknown>) : undefined;
      if (!parent) break;
    }
    if (!parent) continue;
    const last = parts[parts.length - 1];
    const current = (parent as Record<string, unknown>)[last];
    if (typeof current === 'string') (parent as Record<string, unknown>)[last] = text;
    else if (typeof current === 'function' && TEMPLATE_PARAMS[path]) {
      const placeholder = `{${TEMPLATE_PARAMS[path]}}`;
      if (!text.includes(placeholder)) continue;
      (parent as Record<string, unknown>)[last] = (arg: string | number) => text.split(placeholder).join(String(arg));
    }
  }
  return result as LandingCopy;
}

export type LandingOverrides = Record<Lang, Record<string, string>>;
