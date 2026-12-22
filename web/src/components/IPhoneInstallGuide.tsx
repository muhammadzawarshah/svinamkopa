'use client';

import { useEffect, useId, useRef } from 'react';
import { Compass, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import type { Lang } from '@/lib/i18n';
import styles from './IPhoneInstallGuide.module.css';

const copy = {
  en: {
    title: 'Svinamkopa on your iPhone',
    intro: 'Our iPhone app is under App Store review. In the meantime, add Svinamkopa to your Home Screen and open it like an app.',
    steps: [
      ['Open this page in Safari or Chrome', 'On your iPhone or iPad, open the page you want to save in Safari or Chrome. If you are using another browser or an app such as Instagram, copy this page’s link and paste it into Safari or Chrome.'],
      ['Tap Share', 'Tap the Share icon (a square with an arrow pointing up). Depending on your Safari layout, you may need to open the More (…) menu first. In Chrome, the Share icon is at the top right, next to the address bar.'],
      ['Choose “Add to Home Screen”', 'Scroll through the Share menu to find it. If needed, tap “Edit Actions” to add this option.'],
      ['Tap “Add”', 'Keep “Open as Web App” switched on if shown, then tap “Add”. Your Svinamkopa icon will appear on your Home Screen.'],
    ],
    note: 'Open the new icon whenever you want to return. An internet connection is required; you may need to sign in or enter your invitation code again.',
    close: 'Got it',
  },
  lv: {
    title: 'Svinamkopa tavā iPhone',
    intro: 'Mūsu iPhone lietotne pašlaik tiek pārskatīta App Store. Tikmēr pievieno Svinamkopa sākuma ekrānam un atver to kā lietotni.',
    steps: [
      ['Atver šo lapu Safari vai Chrome', 'Savā iPhone vai iPad atver saglabājamo lapu pārlūkā Safari vai Chrome. Ja izmanto citu pārlūku vai lietotni, piemēram, Instagram, nokopē šīs lapas saiti un ielīmē to Safari vai Chrome.'],
      ['Pieskaries kopīgošanas ikonai', 'Pieskaries ikonai ar kvadrātu un augšupvērstu bultiņu (Share). Atkarībā no Safari izkārtojuma vispirms var būt jāatver izvēlne Vairāk (…). Pārlūkā Chrome kopīgošanas ikona atrodas augšējā labajā stūrī blakus adreses joslai.'],
      ['Izvēlies “Pievienot sākuma ekrānam”', 'Ritini kopīgošanas izvēlni līdz “Add to Home Screen”. Ja nepieciešams, pieskaries “Edit Actions”, lai pievienotu šo iespēju.'],
      ['Pieskaries “Pievienot”', 'Ja redzama iespēja “Open as Web App”, atstāj to ieslēgtu un pieskaries “Add”. Svinamkopa ikona parādīsies sākuma ekrānā.'],
    ],
    note: 'Lai atgrieztos, atver jauno ikonu. Nepieciešams interneta savienojums; iespējams, būs atkārtoti jāpiesakās vai jāievada ielūguma kods.',
    close: 'Sapratu',
  },
};

const icons = [Compass, Share, PlusSquare, Smartphone];

/** Native modal gives keyboard focus containment, Escape and focus restoration. */
export function IPhoneInstallGuide({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: Lang }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const introId = useId();
  const text = copy[lang];

  useEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    node.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      node.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} aria-describedby={introId} onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.content} lang={lang} translate="no" data-no-translate="true">
        <button type="button" className={styles.close} aria-label={text.close} onClick={onClose} autoFocus><X size={20} /></button>
        <span className={styles.badge}><Smartphone size={28} aria-hidden="true" /></span>
        <h2 id={titleId}>{text.title}</h2>
        <p id={introId} className={styles.intro}>{text.intro}</p>
        <ol className={styles.steps}>
          {text.steps.map(([title, body], index) => {
            const Icon = icons[index];
            return <li key={title}>
              <span className={styles.stepIcon}><Icon size={21} aria-hidden="true" /></span>
              <div><h3>{index + 1}. {title}</h3><p>{body}</p></div>
            </li>;
          })}
        </ol>
        <p className={styles.note}>{text.note}</p>
        <button type="button" className={styles.done} onClick={onClose}>{text.close}</button>
      </div>
    </dialog>
  );
}
