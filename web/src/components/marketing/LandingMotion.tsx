'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const REVEALS = [
  '.lph-strip li',
  '.lp-story-intro > .lp-eyebrow', '.lp-story-intro > .lp-h2', '.lp-story-intro > .lp-lede', '.lp-story-photo',
  '.lp-story-steps > .lp-section-note', '.lph-step', '.lp-story-steps > .lp-textlink',
  '.lp-editorial-head > *', '.lp-editorial-photo', '.lp-gallery-extras > .lp-tile',
  '.lp-experience-grid > article', '.lp-experience-foot > span',
  '.lp-packages-head > *', '.lp-toggle', '.lp-plan',
  '.lp-faq-intro > *', '.lp-faq',
  '.lp-cta-copy > *', '.lp-footer-signature', '.lp-footer-row',
].join(',');

function enhanceMotion(root: HTMLElement, desktop: boolean) {
  const context = gsap.context(() => {}, root);
  const cleanups: Array<() => void> = [];
  const seen = new WeakSet<HTMLElement>();
  const reveals = new Map<HTMLElement, gsap.core.Tween>();
  let disposed = false;
  let refreshFrame = 0;
  const refresh = () => {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = requestAnimationFrame(() => {
      if (!disposed) ScrollTrigger.refresh();
    });
  };
  const prepare = () => {
    for (const node of root.querySelectorAll<HTMLElement>(REVEALS)) {
      if (seen.has(node)) continue;
      // Closed details are enhanced when opened; never reveal a zero-sized box.
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      seen.add(node);
      // Hydration and async pricing must never hide content already on screen.
      if (box.top < window.innerHeight) {
        node.dataset.motionState = 'revealed';
        continue;
      }
      const photo = node.matches('.lp-editorial-photo,.lp-story-photo,.lp-tile');
      const peers = Array.from(node.parentElement?.children ?? []).filter(child => child.matches(REVEALS));
      const index = Math.max(0, peers.indexOf(node));
      node.dataset.motionState = 'pending';
      const tween = gsap.fromTo(node, {
        opacity: photo ? 1 : 0,
        y: photo ? 30 : 24,
        clipPath: photo ? 'inset(0% 0% 12% 0% round 2px)' : 'none',
      }, {
        opacity: 1, y: 0, clipPath: photo ? 'inset(0% 0% 0% 0% round 2px)' : 'none',
        duration: photo ? 1.15 : .85,
        delay: Math.min(index, 3) * .075,
        ease: 'power3.out',
        scrollTrigger: { trigger: node, start: 'top bottom+=72', once: true },
        onStart: () => { node.dataset.motionState = 'running'; },
        onComplete: () => {
          node.dataset.motionState = 'revealed';
          gsap.set(node, { clearProps: 'opacity,transform,clipPath' });
        },
      });
      reveals.set(node, tween);
    }
  };
  context.add(prepare);
  const mutations = new MutationObserver(() => {
    context.add(prepare);
    refresh();
  });
  mutations.observe(root, { childList: true, subtree: true });
  const revealFocused = (event: FocusEvent) => {
    const node = event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-motion-state="pending"],[data-motion-state="running"]') : null;
    if (node) {
      const tween = reveals.get(node);
      tween?.scrollTrigger?.kill();
      tween?.progress(1).kill();
      node.dataset.motionState = 'revealed';
    }
  };
  root.addEventListener('focusin', revealFocused);

  context.add(() => {
    if (!desktop) return;
    for (const layer of root.querySelectorAll<HTMLElement>('.lp-cinematic-photo,.lp-story-photo,.lp-experience-photo,.lp-cta-photo')) {
      const image = layer.querySelector('img');
      if (!image) continue;
      const hero = layer.matches('.lp-cinematic-photo');
      gsap.fromTo(image, { yPercent: hero ? -2 : -5, scale: hero ? 1.06 : 1.12 }, {
        yPercent: hero ? 5 : 5, scale: hero ? 1.015 : 1.08,
        ease: 'none',
        scrollTrigger: {
          trigger: layer, start: hero ? 'top top' : 'top bottom', end: 'bottom top',
          scrub: 1.15, invalidateOnRefresh: true,
        },
      });
    }
    // The numbered process moves through a quiet, scroll-linked emphasis.
    for (const step of root.querySelectorAll<HTMLElement>('.lph-step')) {
      const number = step.querySelector('.lph-step-n');
      if (number) gsap.fromTo(number, { scale: .9 }, {
        scale: 1, ease: 'none',
        scrollTrigger: { trigger: step, start: 'top 85%', end: 'top 45%', scrub: .7 },
      });
    }
  });

  for (const details of root.querySelectorAll<HTMLDetailsElement>('.lp-faq,.lp-gallery-more')) {
    const summary = details.querySelector('summary');
    if (!summary) continue;
    let expansion: gsap.core.Tween | null = null;
    let expanding = false;
    const clear = () => { details.style.removeProperty('height'); details.style.removeProperty('overflow'); };
    const settle = () => {
      if (!expansion) return;
      expansion.kill();
      expansion = null;
      details.open = expanding;
      clear();
      refresh();
    };
    const click = (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const height = details.getBoundingClientRect().height;
      const opening = expansion ? !expanding : !details.open;
      expansion?.kill();
      expanding = opening;
      clear();
      details.open = true;
      const target = opening ? details.getBoundingClientRect().height : summary.getBoundingClientRect().height;
      context.add(() => {
        gsap.set(details, { height, overflow: 'hidden' });
        expansion = gsap.to(details, {
          height: target, duration: opening ? .55 : .35, ease: 'power3.inOut',
          onComplete: () => {
            details.open = opening;
            expansion = null;
            clear();
            context.add(prepare);
            refresh();
          },
        });
      });
    };
    summary.addEventListener('click', click);
    window.addEventListener('resize', settle);
    cleanups.push(() => {
      summary.removeEventListener('click', click);
      window.removeEventListener('resize', settle);
      settle();
      clear();
    });
  }

  if (desktop) {
    const cards = new WeakMap<HTMLElement, { rx: ReturnType<typeof gsap.quickTo>; ry: ReturnType<typeof gsap.quickTo> }>();
    const buttons = new WeakMap<HTMLElement, { x: ReturnType<typeof gsap.quickTo>; y: ReturnType<typeof gsap.quickTo> }>();
    let card: HTMLElement | null = null;
    let button: HTMLElement | null = null;
    const resetCard = () => {
      if (!card) return;
      const node = card;
      card = null;
      node.classList.remove('is-pointer-active');
      cards.get(node)?.rx(0);
      cards.get(node)?.ry(0);
    };
    const resetButton = () => {
      if (!button) return;
      const node = button;
      button = null;
      buttons.get(node)?.x(0);
      buttons.get(node)?.y(0);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return;
      const nextCard = event.target.closest<HTMLElement>('.lp-plan,.lp-private-card');
      if (nextCard !== card) { resetCard(); card = nextCard; }
      if (card && card.dataset.motionState !== 'running' && card.dataset.motionState !== 'pending') {
        const node = card;
        const box = node.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
        const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
        node.classList.add('is-pointer-active');
        node.style.setProperty('--card-x', x * 100 + '%');
        node.style.setProperty('--card-y', y * 100 + '%');
        context.add(() => {
          if (!cards.has(node)) {
            gsap.set(node, { transformPerspective: 1200 });
            cards.set(node, {
              rx: gsap.quickTo(node, 'rotationX', { duration: .55, ease: 'power3.out' }),
              ry: gsap.quickTo(node, 'rotationY', { duration: .55, ease: 'power3.out' }),
            });
          }
          cards.get(node)!.rx((.5 - y) * 4);
          cards.get(node)!.ry((x - .5) * 4);
        });
      }
      const nextButton = event.target.closest<HTMLElement>('.lp-cinematic-actions .lph-btn,.lp-cta .lp-btn');
      if (nextButton !== button) { resetButton(); button = nextButton; }
      if (button) {
        const node = button;
        const box = node.getBoundingClientRect();
        context.add(() => {
          if (!buttons.has(node)) buttons.set(node, {
            x: gsap.quickTo(node, 'x', { duration: .45, ease: 'power3.out' }),
            y: gsap.quickTo(node, 'y', { duration: .45, ease: 'power3.out' }),
          });
          buttons.get(node)!.x((event.clientX - box.left - box.width / 2) * .07);
          buttons.get(node)!.y((event.clientY - box.top - box.height / 2) * .12);
        });
      }
    };
    const leave = () => { resetCard(); resetButton(); };
    root.addEventListener('pointermove', move, { passive: true });
    root.addEventListener('pointerleave', leave);
    cleanups.push(() => {
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', leave);
      root.querySelectorAll<HTMLElement>('.is-pointer-active').forEach(node => {
        node.classList.remove('is-pointer-active');
        node.style.removeProperty('--card-x'); node.style.removeProperty('--card-y');
      });
    });
  }

  const loaded = () => refresh();
  root.addEventListener('load', loaded, true);
  void document.fonts.ready.then(() => { if (!disposed) refresh(); });
  refresh();
  return () => {
    disposed = true;
    mutations.disconnect();
    root.removeEventListener('focusin', revealFocused);
    root.removeEventListener('load', loaded, true);
    cleanups.forEach(cleanup => cleanup());
    cancelAnimationFrame(refreshFrame);
    context.revert();
    root.querySelectorAll<HTMLElement>('[data-motion-state]').forEach(node => { delete node.dataset.motionState; });
  };
}

export function LandingMotion() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>('.lp');
    if (!root) return;
    const media = gsap.matchMedia();
    media.add({
      desktop: '(min-width: 900px) and (hover: hover) and (pointer: fine)',
      reduced: '(prefers-reduced-motion: reduce)',
      motion: '(prefers-reduced-motion: no-preference)',
    }, context => {
      if (context.conditions?.reduced) {
        root.dataset.motion = 'reduced';
        return () => { delete root.dataset.motion; };
      }
      root.dataset.motion = 'ready';
      const cleanup = enhanceMotion(root, Boolean(context.conditions?.desktop));
      return () => { cleanup(); delete root.dataset.motion; };
    });
    return () => media.revert();
  }, []);
  return null;
}
