export interface StoryChapter {
  number: string;
  eyebrow: string;
  title: string;
  paragraphs: string[];
  quote?: string;
  primaryImage: {
    src: string;
    alt: string;
    caption?: string;
    /** CSS object-position: keeps faces in frame when a portrait photo is cropped. */
    position?: string;
  };
  secondaryImage?: {
    src: string;
    alt: string;
    caption?: string;
    position?: string;
  };
}

export interface StoryPageContent {
  backToHome: string;
  hero: {
    eyebrow: string;
    title1: string;
    title2: string;
    subtitle: string;
    note: string;
  };
  chapters: StoryChapter[];
  cta: {
    eyebrow: string;
    title: string;
    description: string;
    primaryBtn: string;
    secondaryBtn: string;
  };
}

export const STORY_DATA: Record<'lv' | 'en', StoryPageContent> = {
  lv: {
    backToHome: 'Atpakaļ uz sākumlapu',
    hero: {
      eyebrow: 'MŪSU CEĻOJUMS • KOPŠ 2026. GADA JŪLIJA',
      title1: 'Atmiņas, kas',
      title2: 'paliek uz mūžu.',
      subtitle: 'Kā mūsu pašu kāzu organizēšana un mirkļu saglabāšana kļuva par iedvesmu radīt platformu skaistiem mīlas stāstiem un neaizmirstamām svinībām.',
      note: '2026. gada jūlijs • Kur viss sākās',
    },
    chapters: [
      {
        number: '01',
        eyebrow: 'SĀKUMS',
        title: 'Mūsu stāsts sākās ar mūsu pašu kāzām',
        paragraphs: [
          'Kad mēs apprecējāmies 2026. gada jūlijā, mēs vēlējāmies, lai ceļš līdz mūsu īpašajai dienai būtu tikpat skaists kā pati diena.',
          'Mēs vēlējāmies visu organizēt vienuviet, katru detaļu paturēt kontrolē un brīvību baudīt šo pieredzi bez satraukuma par darāmajiem darbiem.',
          'Tāpēc mēs izveidojām savu kāzu mājaslapu un lietotni, lai to padarītu iespējamu.',
        ],
        quote: 'Mēs vēlējāmies, lai ceļš līdz mūsu īpašajai dienai būtu tikpat skaists kā pati diena.',
        primaryImage: {
          src: '/marketing/wedding/couple-laughing-bw.webp',
          position: 'center 40%',
          alt: 'Melnbalts foto ar līgavu un līgavaini smejoties',
          caption: 'Mūsu kāzas, 2026. gada jūlijs',
        },
        secondaryImage: {
          src: '/marketing/wedding/couple-embrace.webp',
          position: 'center 30%',
          alt: 'Līgavainis apskauj līgavu dārzā',
          caption: 'Mīlestība un miers pirms ceremonijas',
        },
      },
      {
        number: '02',
        eyebrow: 'PĀRMAIŅA',
        title: 'Viss vienuviet — patiesa atšķirība',
        paragraphs: [
          'Tas, ka viss bija vienuviet, radīja patiesu atšķirību. Mēs viegli redzējām, kas jau ir noorganizēts, kam vēl jāpievērš uzmanība un kas gaidāms tālāk.',
          'Process kļuva skaidrāks, vienkāršāks un baudāmāks, dodot mieru koncentrēties uz pašu svarīgāko — svinēt mūsu mīlestību un radīt atmiņas ar tuvākajiem cilvēkiem.',
          'Šī pieredze mūs iedvesmoja radīt ko vairāk.',
        ],
        primaryImage: {
          src: '/marketing/wedding/champagne-tower.webp',
          position: 'center 40%',
          alt: 'Šampanieša tornis un priecīgi viesi',
          caption: 'Kopīgs tosts par jaunu sākumu',
        },
        secondaryImage: {
          src: '/marketing/wedding/dance-by-lake.webp',
          alt: 'Pāris dejo pie ezera',
          caption: 'Pirmā deja saulrietā',
        },
      },
      {
        number: '03',
        eyebrow: 'RĪKI ORGANIZATORIEM',
        title: 'Iedvesma palīdzēt kāzu organizatoriem',
        paragraphs: [
          'Mēs sapratām, ka kāzu organizatori ir pelnījuši rīkus, kas atvieglo viņu darbu, palīdz saglabāt kārtību un sniedz lielāku brīvību radošumam.',
          'Mēs iztēlojāmies platformu, kurā idejas kļūst par plāniem, katra detaļa saplūst vienotā veselumā un organizatori var iedzīvināt katra pāra unikālo vīziju.',
        ],
        quote: 'Vieta, kur idejas pārtop nevainojamos plānos un organizatori var iedzīvināt katra pāra sapni.',
        primaryImage: {
          src: '/marketing/wedding/bride-by-lake.webp',
          position: 'center 45%',
          alt: 'Līgava baltā kleitā ezera krastā',
          caption: 'Katra detaļa pārdomāta un saskaņota',
        },
        secondaryImage: {
          src: '/marketing/wedding/first-dance-garden.webp',
          position: 'center 55%',
          alt: 'Pāris dejo dārza ielokā',
          caption: 'Maģiski mirkļi, kas paliek sirdī',
        },
      },
      {
        number: '04',
        eyebrow: 'TĀLĀK PAR KĀZU DIENU',
        title: 'Mirkļi, kas pelnījuši dzīvot mūžīgi',
        paragraphs: [
          'Taču mēs zinājām arī to, ka mūsu vīzijai jāsniedzas tālāk par pašu kāzu dienu.',
          'Kāzas sastāv no tūkstošiem mazu mirkļu — laimes asarām, smiekliem, sirsnīgiem solījumiem un atmiņām, kurās dalāmies ar mīļotajiem cilvēkiem. Diena paiet, bet tās nozīme paliek ar mums mūžīgi.',
          'Mēs ticam, ka šie mirkļi ir pelnījuši īpašu vietu, kur dzīvot tālāk.',
          'Tāpēc mūsu platforma apvieno skaistu kāzu radīšanas ceļu ar atmiņu saglabāšanas prieku. Vieta, kur kāzu organizatori var radīt neaizmirstamas svinības, un pāri var atgriezties pie savām dārgajām atmiņām, atkal izjust tā brīža emocijas un no jauna izdzīvot mirkļus, kas padarīja viņu dienu unikālu, — visa mūža garumā.',
        ],
        quote: 'Mēs palīdzam radīt maģiju. Jūs saglabājat atmiņas. Mūžīgi.',
        primaryImage: {
          src: '/marketing/wedding/couple-rowing-boat.webp',
          position: 'center 55%',
          alt: 'Līgavainis ved līgavu laivā pa ezeru',
          caption: 'Kopīgs ceļojums mūža garumā',
        },
        secondaryImage: {
          src: '/marketing/wedding/couple-swings.webp',
          position: 'center 60%',
          alt: 'Pāris sēž dārza šūpolēs',
          caption: 'Sirsnīgs smaids un neviltots prieks',
        },
      },
      {
        number: '05',
        eyebrow: 'MŪSU MISIJA',
        title: 'Mīlestības stāsts, kas turpinās',
        paragraphs: [
          'Tas, kas sākās kā risinājums mūsu pašu kāzām, ir izaudzis par vīziju padarīt kāzu plānošanu patīkamāku, svinības — neaizmirstamākas un atmiņas — mūžīgas.',
          'Jo mēs ticam, ka kāzu plānošanai jābūt skaistam ceļojumam, katrs mīlas stāsts ir pelnījis neaizmirstamas svinības, un ceļā radītās atmiņas nekad nedrīkst aizmirst.',
        ],
        primaryImage: {
          src: '/marketing/wedding/couple-hammock.webp',
          position: 'center 70%',
          alt: 'Pāris smejoties guļ šūpuļtīklā',
          caption: 'Miers, prieks un kopā būšana',
        },
        secondaryImage: {
          src: '/marketing/wedding/twirl-by-lake.webp',
          alt: 'Līgavainis griež līgavu dejā pie ezera',
          caption: 'Sviniet katru mirkli',
        },
      },
    ],
    cta: {
      eyebrow: 'JŪSU ĪPAŠĀ DIENA',
      title: 'Sāciet veidot savu kāzu stāstu',
      description: 'Pievienojieties Svinamkopa un izbaudiet mierpilnu kāzu plānošanu un skaistu atmiņu saglabāšanu.',
      primaryBtn: 'Apskatīt piedāvājumus',
      secondaryBtn: 'Atpakaļ uz sākumu',
    },
  },
  en: {
    backToHome: 'Back to Overview',
    hero: {
      eyebrow: 'OUR JOURNEY • EST. JULY 2026',
      title1: 'Memories that',
      title2: 'last forever.',
      subtitle: 'How planning our own wedding and capturing every candid memory inspired a modern platform for unforgettable celebrations and timeless keepsakes.',
      note: 'July 2026 • Where it all began',
    },
    chapters: [
      {
        number: '01',
        eyebrow: 'THE BEGINNING',
        title: 'Our story began with our own wedding',
        paragraphs: [
          'When we got married in July 2026, we wanted the journey leading up to our special day to feel just as beautiful as the day itself.',
          'We wanted everything organised in one place, every detail under control, and the freedom to enjoy the experience without feeling overwhelmed by everything that needed to be done.',
          'So, we built our own wedding website and app to make that possible.',
        ],
        quote: 'We wanted the journey leading up to our special day to feel just as beautiful as the day itself.',
        primaryImage: {
          src: '/marketing/wedding/couple-laughing-bw.webp',
          position: 'center 40%',
          alt: 'Black and white photo of the bride and groom laughing together',
          caption: 'Our wedding, July 2026',
        },
        secondaryImage: {
          src: '/marketing/wedding/couple-embrace.webp',
          position: 'center 30%',
          alt: 'Groom holding bride close in the garden',
          caption: 'Peace and intimacy before the celebration',
        },
      },
      {
        number: '02',
        eyebrow: 'THE DIFFERENCE',
        title: 'Everything in one place made a real difference',
        paragraphs: [
          'Having everything in one place made a real difference. We could easily see what had been organised, what still needed attention, and what was coming next.',
          'The process became clearer, simpler and more enjoyable, giving us more peace of mind to focus on what truly mattered — celebrating our love and creating memories with the people closest to us.',
          'That experience inspired us to create something more.',
        ],
        primaryImage: {
          src: '/marketing/wedding/champagne-tower.webp',
          position: 'center 40%',
          alt: 'Champagne tower and joyful guests',
          caption: 'A heartfelt toast to new beginnings',
        },
        secondaryImage: {
          src: '/marketing/wedding/dance-by-lake.webp',
          alt: 'The couple dancing on the lawn by the lake',
          caption: 'First dance under the golden sunset',
        },
      },
      {
        number: '03',
        eyebrow: 'FOR PLANNERS & COUPLES',
        title: 'Empowering organisers to bring dreams to life',
        paragraphs: [
          "We realised that wedding organisers deserve tools that make their work easier, help them stay organised and give them more freedom to focus on their creativity.",
          "We envisioned a platform where ideas could become plans, every detail could come together seamlessly, and wedding organisers could bring each couple's unique vision to life.",
        ],
        quote: 'A platform where ideas turn into seamless reality, giving planners freedom to create pure magic.',
        primaryImage: {
          src: '/marketing/wedding/bride-by-lake.webp',
          position: 'center 45%',
          alt: 'A bride in her white gown on the lawn beside the lake',
          caption: 'Every detail planned and perfected',
        },
        secondaryImage: {
          src: '/marketing/wedding/first-dance-garden.webp',
          position: 'center 55%',
          alt: 'Couple dancing under the trees',
          caption: 'Unforgettable moments of pure joy',
        },
      },
      {
        number: '04',
        eyebrow: 'BEYOND THE DAY',
        title: 'Moments that deserve a permanent home',
        paragraphs: [
          'But we also knew that our vision had to go beyond the wedding day itself.',
          'A wedding is made up of thousands of little moments — the happy tears, the laughter, the heartfelt promises and the memories shared with the people we love. The day may pass, but its meaning stays with us forever.',
          'We believe these moments deserve a special place to live on.',
          'That’s why our platform brings together the journey of creating a beautiful wedding and the joy of preserving its memories. A place where wedding organisers can create extraordinary celebrations, and couples can return to their precious memories, relive the emotions and revisit the moments that made their day uniquely theirs — for a lifetime.',
        ],
        quote: 'We help create the magic. You keep the memories. Forever.',
        primaryImage: {
          src: '/marketing/wedding/couple-rowing-boat.webp',
          position: 'center 55%',
          alt: 'Groom rowing bride across the serene lake',
          caption: 'A lifelong journey begins together',
        },
        secondaryImage: {
          src: '/marketing/wedding/couple-swings.webp',
          position: 'center 60%',
          alt: 'The couple sitting on garden swings laughing',
          caption: 'Unfiltered laughter and shared memories',
        },
      },
      {
        number: '05',
        eyebrow: 'OUR MISSION',
        title: 'A love story that continues to grow',
        paragraphs: [
          'What began as a solution for our own wedding has grown into a vision to make wedding planning more enjoyable, celebrations more extraordinary, and memories everlasting.',
          'Because we believe that planning a wedding should be a beautiful journey, every love story deserves an unforgettable celebration, and the memories created along the way should never be forgotten.',
        ],
        primaryImage: {
          src: '/marketing/wedding/couple-hammock.webp',
          position: 'center 70%',
          alt: 'Couple laughing together in a hammock',
          caption: 'Comfort, presence, and pure romance',
        },
        secondaryImage: {
          src: '/marketing/wedding/twirl-by-lake.webp',
          alt: 'The groom twirling the bride by the lake',
          caption: 'Celebrate every single moment',
        },
      },
    ],
    cta: {
      eyebrow: 'YOUR SPECIAL CELEBRATION',
      title: 'Begin creating your wedding journey',
      description: 'Join Svinamkopa today for effortless wedding planning and a private keepsake space for all your memories.',
      primaryBtn: 'Explore Packages',
      secondaryBtn: 'Back to Overview',
    },
  },
};
