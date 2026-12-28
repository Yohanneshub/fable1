import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { ScatteredTextField } from './components/ScatteredTextField';
import {
  clamp,
  MeasuredLayout,
  quarticEaseOut,
  RectBox,
  smootherstep,
} from './lib/choreography';
import {
  ABOUT_LEDE_TOKENS,
  BOOKLET_TABS,
  BookletTabId,
  HERO_SOURCE_TEXT,
  ROOM_NAMES,
  SPEC_TABLE_BOTTOM,
  SPEC_TABLE_TOP,
  STAT_CARDS,
} from './lib/content';
import { createSceneController, SceneController } from './lib/scene3d';

function measureDocumentRect(el: HTMLElement | null, scrollY: number): RectBox {
  if (!el) {
    return { left: 0, top: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  const r = el.getBoundingClientRect();
  const left = r.left;
  const top = r.top + scrollY;
  return {
    left,
    top,
    width: r.width,
    height: r.height,
    cx: left + r.width * 0.5,
    cy: top + r.height * 0.5,
  };
}

function copyTextToClipboard(text: string): void {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text: string): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // Ignore clipboard restriction
  }
  document.body.removeChild(ta);
}

export default function App() {
  const [activeTabId, setActiveTabId] = useState<BookletTabId>('tracks');
  const [bookletCopied, setBookletCopied] = useState(false);
  const [specCopied, setSpecCopied] = useState(false);
  const [discCountText, setDiscCountText] = useState('00');
  const [webglActive, setWebglActive] = useState(false);
  const [staticMode, setStaticMode] = useState(false);

  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const ctaBarRef = useRef<HTMLAnchorElement | null>(null);
  const aboutLedeRef = useRef<HTMLParagraphElement | null>(null);
  const discRowRef = useRef<HTMLDivElement | null>(null);
  const discSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stat05Ref = useRef<HTMLDivElement | null>(null);
  const bookletPinRef = useRef<HTMLElement | null>(null);
  const bookletRightLineRef = useRef<HTMLSpanElement | null>(null);
  const specPinRef = useRef<HTMLElement | null>(null);
  const specFBoxRef = useRef<HTMLDivElement | null>(null);

  const lenisRef = useRef<Lenis | null>(null);
  const sceneRef = useRef<SceneController | null>(null);
  const layoutRef = useRef<MeasuredLayout | null>(null);
  const bookletTimerRef = useRef<number>(0);
  const specTimerRef = useRef<number>(0);
  const countAnimatedRef = useRef(false);

  const activeTabIndex = useMemo(
    () => Math.max(0, BOOKLET_TABS.findIndex((t) => t.id === activeTabId)),
    [activeTabId]
  );
  const activeTab = BOOKLET_TABS[activeTabIndex];

  const handleCopyBooklet = useCallback(() => {
    copyTextToClipboard(activeTab.text);
    setBookletCopied(true);
    window.clearTimeout(bookletTimerRef.current);
    bookletTimerRef.current = window.setTimeout(() => setBookletCopied(false), 1600);
  }, [activeTab.text]);

  const handleCopyEditionId = useCallback((value: string) => {
    copyTextToClipboard(value);
    setSpecCopied(true);
    window.clearTimeout(specTimerRef.current);
    specTimerRef.current = window.setTimeout(() => setSpecCopied(false), 1600);
  }, []);

  const scrollToTarget = useCallback((targetId: string) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const lenis = lenisRef.current;
    if (lenis) {
      lenis.scrollTo(el, { offset: 0 });
    } else {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Measure live DOM positions, wire Lenis smooth scrolling, 3D scene choreography, word reveal, and booklet headline slide
  useEffect(() => {
    const mountEl = webglMountRef.current;
    if (!mountEl) return;

    const controller = createSceneController(mountEl, (isAvailable) => {
      setWebglActive(isAvailable);
    });
    sceneRef.current = controller;

    const staticQuery = window.matchMedia('(max-height: 540px), (prefers-reduced-motion: reduce)');
    const isStaticViewport = () => staticQuery.matches;

    let currentStatic = isStaticViewport();
    setStaticMode(currentStatic);

    const measureAll = () => {
      currentStatic = isStaticViewport();
      setStaticMode(currentStatic);

      const scrollY = window.scrollY || window.pageYOffset || 0;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scrollHeight = document.documentElement.scrollHeight;

      const heroRect = measureDocumentRect(heroRef.current, scrollY);
      const ctaBar = measureDocumentRect(ctaBarRef.current, scrollY);
      const discRowRect = measureDocumentRect(discRowRef.current, scrollY);
      const discSlots = ROOM_NAMES.map((_, i) =>
        measureDocumentRect(discSlotRefs.current[i], scrollY)
      );
      const bookletRect = measureDocumentRect(bookletPinRef.current, scrollY);
      const specRect = measureDocumentRect(specPinRef.current, scrollY);
      const specStage = specPinRef.current?.firstElementChild;
      // A toolbar resize can occur while the stage is already stuck to the viewport.
      const specFBox = measureDocumentRect(specFBoxRef.current,
        specStage ? specRect.top - specStage.getBoundingClientRect().top : scrollY);

      const layout: MeasuredLayout = {
        vw,
        vh,
        scrollHeight,
        heroTop: heroRect.top,
        heroHeight: heroRect.height,
        ctaBar,
        discRowTop: discRowRect.top,
        discRowHeight: discRowRect.height,
        discSlots,
        bookletPinTop: bookletRect.top,
        bookletPinHeight: bookletRect.height,
        specPinTop: specRect.top,
        specPinHeight: specRect.height,
        specStageHeight: specStage?.clientHeight ?? vh,
        specFBox,
      };
      layoutRef.current = layout;
      controller.setLayout(layout, currentStatic);
      updateScrollDrivenUI(scrollY);
    };

    const updateScrollDrivenUI = (scrollY: number) => {
      const layout = layoutRef.current;
      if (!layout) return;

      const out = controller.setScroll(scrollY);
      const maxScroll = Math.max(1, layout.scrollHeight - layout.vh);
      const overall = clamp(scrollY / maxScroll, 0, 1);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${overall})`;
      }

      // Word-by-word lede reveal (14% -> 100% left-to-right as paragraph travels up viewport)
      const ledeEl = aboutLedeRef.current;
      if (ledeEl) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const words = ledeEl.querySelectorAll<HTMLElement>('.lede-word');
        if (reduced) {
          words.forEach((w) => w.classList.add('is-lit'));
        } else {
          const r = ledeEl.getBoundingClientRect();
          const startY = layout.vh * 0.92;
          const endY = layout.vh * 0.24 - r.height * 0.4;
          const progress = clamp((startY - r.top) / Math.max(1, startY - endY), 0, 1);
          const litCount = Math.floor(progress * (words.length + 1));
          words.forEach((w, idx) => {
            if (idx < litCount) w.classList.add('is-lit');
            else w.classList.remove('is-lit');
          });
        }
      }

      // Booklet staggered headline: "the ears." slides right until 32px from right edge as pinned section begins
      const rightLine = bookletRightLineRef.current;
      if (rightLine && out && !currentStatic) {
        const slideT = smootherstep(0, 0.36, out.bookletProgress);
        const stage = rightLine.closest('.section-booklet-stage') as HTMLElement | null;
        if (stage) {
          const stageWidth = stage.clientWidth;
          const padRight = parseFloat(getComputedStyle(stage).paddingRight) || 0;
          const lineWidth = rightLine.offsetWidth;
          const mobile = layout.vw < 760;
          const baseLeft = mobile ? 0 : (stageWidth - padRight * 2) * 0.3;
          const targetLeft = Math.max(baseLeft, stageWidth - padRight - (mobile ? padRight : 32) - lineWidth);
          const deltaX = (targetLeft - baseLeft) * slideT;
          rightLine.style.transform = `translate3d(${deltaX.toFixed(1)}px, 0, 0)`;
        }
      } else if (rightLine) {
        rightLine.style.transform = '';
      }
    };

    // Lenis smooth scrolling on desktop non-reduced-motion (lerp 0.12, wheel smoothing on, touch native)
    let lenis: Lenis | null = null;
    let lenisRaf = 0;

    const startLenisIfEligible = () => {
      if (lenis) {
        lenis.destroy();
        lenis = null;
        lenisRef.current = null;
      }
      if (lenisRaf) {
        cancelAnimationFrame(lenisRaf);
        lenisRaf = 0;
      }

      if (isStaticViewport() || window.matchMedia('(pointer: coarse)').matches) return;

      lenis = new Lenis({
        lerp: 0.12,
        smoothWheel: true,
        syncTouch: false,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ({ scroll }: { scroll: number }) => {
        updateScrollDrivenUI(scroll);
      });

      const rafLoop = (time: number) => {
        if (!lenis) return;
        lenis.raf(time);
        lenisRaf = requestAnimationFrame(rafLoop);
      };
      lenisRaf = requestAnimationFrame(rafLoop);
    };

    const onNativeScroll = () => {
      if (!lenis) {
        updateScrollDrivenUI(window.scrollY || window.pageYOffset || 0);
      }
    };

    const onResize = () => {
      const nextStatic = isStaticViewport();
      if (nextStatic !== currentStatic) {
        startLenisIfEligible();
      }
      measureAll();
    };

    startLenisIfEligible();
    measureAll();

    // Re-measure once web fonts finish loading so text boxes & F metrics match exact DOM heights
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) measureAll();
    });

    window.addEventListener('scroll', onNativeScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    staticQuery.addEventListener('change', onResize);
    const observer = new ResizeObserver(measureAll);
    if (heroRef.current) observer.observe(heroRef.current);

    return () => {
      alive = false;
      observer.disconnect();
      staticQuery.removeEventListener('change', onResize);
      window.removeEventListener('scroll', onNativeScroll);
      window.removeEventListener('resize', onResize);
      if (lenisRaf) cancelAnimationFrame(lenisRaf);
      if (lenis) lenis.destroy();
      lenisRef.current = null;
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Generic IntersectionObserver reveals (15% visible threshold) + "05" quartic ease-out count-up
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealEls = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
    const atticEl = document.querySelector<HTMLElement>('.disc-cell-attic');

    if (reduced) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
      atticEl?.classList.add('is-visible');
      setDiscCountText('05');
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    revealEls.forEach((el) => revealObserver.observe(el));
    if (atticEl) revealObserver.observe(atticEl);

    let countRaf = 0;
    const statNode = stat05Ref.current;
    const countObserver = new IntersectionObserver(
      (entries) => {
        if (
          entries.some((e) => e.isIntersecting) &&
          !countAnimatedRef.current
        ) {
          countAnimatedRef.current = true;
          const start = performance.now();
          const duration = 1500;
          const step = (now: number) => {
            const t = clamp((now - start) / duration, 0, 1);
            const eased = quarticEaseOut(t);
            const val = Math.round(eased * 5);
            setDiscCountText(String(val).padStart(2, '0'));
            if (t < 1) {
              countRaf = requestAnimationFrame(step);
            }
          };
          countRaf = requestAnimationFrame(step);
          countObserver.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    if (statNode) countObserver.observe(statNode);

    return () => {
      revealObserver.disconnect();
      countObserver.disconnect();
      if (countRaf) cancelAnimationFrame(countRaf);
    };
  }, []);

  useEffect(() => {
    return () => {
      window.clearTimeout(bookletTimerRef.current);
      window.clearTimeout(specTimerRef.current);
    };
  }, []);

  return (
    <>
      {/* Fixed 2px neon scroll progress bar */}
      <div
        ref={progressBarRef}
        className="scroll-progress"
        aria-hidden="true"
        data-testid="scroll-progress"
      />

      {/* Single fixed full-viewport transparent 3D WebGL stage */}
      <div
        ref={webglMountRef}
        className="webgl-stage"
        aria-hidden="true"
        data-testid="webgl-stage"
      />

      <main className={webglActive ? 'scene-ready' : undefined}>
        {/* 4.1 HERO */}
        <section
          ref={heroRef}
          id="hero"
          className="section-hero"
          aria-label="Fable — Five Rooms"
        >
          <ScatteredTextField
            sourceText={HERO_SOURCE_TEXT}
            seed={3}
            testId="hero-text-field"
          />

          <header className="hero-top">
            <div className="strip mono-caps">
              <span className="bullet">Fable / 5CD Set</span>
              <span className="bullet">5CD edition</span>
              <nav className="hero-nav" aria-label="Primary">
                <a
                  href="#about"
                  className="nav-link"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToTarget('about');
                  }}
                >
                  About
                </a>
                <a
                  href="#booklet"
                  className="nav-link"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToTarget('booklet');
                  }}
                >
                  Booklet
                </a>
                <a
                  href="#spec"
                  className="nav-link"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToTarget('spec');
                  }}
                >
                  Spec
                </a>
              </nav>
            </div>
          </header>

          <div className="hero-wordmark-wrap">
            <h1 className="hero-wordmark">Fable</h1>
          </div>

          <div className="hero-cta-wrap">
            <a
              ref={ctaBarRef}
              href="#about"
              className="hero-cta-bar"
              data-testid="hero-cta-bar"
              onClick={(e) => {
                e.preventDefault();
                scrollToTarget('about');
              }}
            >
              <span className="hero-cta-arrow" aria-hidden="true">
                ↗
              </span>
              <span>Explore the set</span>
              <span className="hero-cta-arrow" aria-hidden="true">
                ↗
              </span>
            </a>
          </div>
        </section>

        {/* 4.2 ABOUT */}
        <section id="about" className="section-about" aria-label="About this album">
          <div className="strip mono-caps reveal" style={{ ['--reveal-delay' as string]: '0s' }}>
            <span className="bullet">About this album</span>
          </div>

          <p ref={aboutLedeRef} className="about-lede">
            {ABOUT_LEDE_TOKENS.map((tok, idx) => {
              if (tok.type === 'word') {
                return (
                  <span key={idx} className="lede-word">
                    {tok.text}{' '}
                  </span>
                );
              }
              if (tok.type === 'note' && tok.lines) {
                return (
                  <span key={idx} className="lede-note">
                    <span>{tok.lines[0]}</span>
                    <span>{tok.lines[1]}</span>
                  </span>
                );
              }
              return (
                <span
                  key={idx}
                  className={`lede-rule ${tok.arrow ? 'lede-rule-arrow' : ''}`}
                  aria-hidden="true"
                />
              );
            })}
          </p>

          {/* Five-column disc row */}
          <div
            ref={discRowRef}
            className="disc-row reveal"
            style={{ ['--reveal-delay' as string]: '0.1s' }}
            data-testid="disc-row"
          >
            {ROOM_NAMES.map((room, idx) => {
              const isAttic = idx === ROOM_NAMES.length - 1;
              return (
                <div
                  key={room}
                  className={`disc-cell ${isAttic ? 'disc-cell-attic' : ''}`}
                >
                  <span className="mono-caps disc-cell-label">{room}</span>
                  <div
                    ref={(el) => {
                      discSlotRefs.current[idx] = el;
                    }}
                    className="disc-cell-slot"
                    aria-hidden="true"
                  />
                </div>
              );
            })}
          </div>

          {/* Three stat cards */}
          <div className="stat-grid">
            {STAT_CARDS.map((card, idx) => (
              <div
                key={card.id}
                ref={card.animateCount ? stat05Ref : undefined}
                className="stat-card reveal"
                style={{
                  ['--reveal-delay' as string]: `${0.1 * (idx + 1)}s`,
                }}
              >
                <div className="stat-number" data-testid={`stat-${card.id}`}>
                  {card.animateCount ? discCountText : card.value}
                </div>
                <div className="stat-caption">{card.caption}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 4.3 BOOKLET */}
        <section
          ref={bookletPinRef}
          id="booklet"
          className="section-booklet-pin"
          aria-label="Booklet"
        >
          <div className="section-booklet-stage">
            <ScatteredTextField
              sourceText={activeTab.fieldText}
              seed={7}
              testId="booklet-text-field"
            />

            <div className="booklet-top">
              <span className="mono-caps bullet">FIVE / CD EDITION</span>

              <div
                className="segmented-control"
                role="tablist"
                aria-label="Booklet sections"
              >
                <span
                  className="segmented-slab"
                  aria-hidden="true"
                  style={{
                    transform: `translateX(${activeTabIndex * 100}%)`,
                  }}
                />
                {BOOKLET_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={activeTabId === tab.id}
                    aria-controls="booklet-panel"
                    className="segmented-btn mono-caps"
                    onClick={() => setActiveTabId(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="neon-action-btn mono-caps"
                onClick={handleCopyBooklet}
              >
                {bookletCopied ? 'Copied' : 'Copy booklet'}
              </button>
            </div>

            <div className="booklet-headline">
              <span className="booklet-line">For</span>
              <span
                ref={bookletRightLineRef}
                className="booklet-line booklet-line-right"
              >
                the ears.
              </span>
            </div>

            <div className="booklet-lower">
              <div className="booklet-notes-wrap">
                <label
                  htmlFor="booklet-panel"
                  className="mono-caps bullet"
                >
                  Liner notes
                </label>
                <textarea
                  id="booklet-panel"
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab.id}`}
                  readOnly
                  value={activeTab.text}
                  className="booklet-notes-box"
                />
              </div>

              <div className="strip mono-caps">
                <span className="bullet">FABLE / FIVE ROOMS</span>
                <span className="bullet">COMPACT DISC 05</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4.4 SPEC */}
        <section
          ref={specPinRef}
          id="spec"
          className="section-spec-pin"
          aria-label="Fable Five Rooms specification"
        >
          <div className="section-spec">
            <div className="strip mono-caps">
              <span className="bullet">Fable Five Rooms specification</span>
            </div>

            <div className="spec-grid">
              <div className="spec-tables">
                <dl className="spec-table mono-caps">
                  {SPEC_TABLE_TOP.map((row) => (
                    <div key={row.label} className="spec-row">
                      <dt>{row.label}</dt>
                      <dd>
                        <span>{row.value}</span>
                        {row.copyValue && (
                          <button
                            type="button"
                            className="spec-copy-btn mono-caps"
                            aria-label={`Copy ${row.copyValue}`}
                            onClick={() => handleCopyEditionId(row.copyValue!)}
                          >
                            {specCopied ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                <dl className="spec-table mono-caps">
                  {SPEC_TABLE_BOTTOM.map((row) => (
                    <div key={row.label} className="spec-row">
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div
                ref={specFBoxRef}
                className="spec-f-box"
                data-testid="spec-f-box"
              >
                <span className="crop-mark crop-tl" aria-hidden="true" />
                <span className="crop-mark crop-tr" aria-hidden="true" />
                <span className="crop-mark crop-bl" aria-hidden="true" />
                <span className="crop-mark crop-br" aria-hidden="true" />
                <span
                  className={`spec-f-letter ${
                    webglActive && !staticMode ? 'is-webgl-hidden' : ''
                  }`}
                  aria-hidden="true"
                >
                  F
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 4.5 FOOTER */}
      <footer className="section-footer">
        <div className="strip mono-caps">
          <span className="bullet">Fable / 5CD Set</span>
          <a
            href="#booklet"
            className="nav-link bullet"
            onClick={(e) => {
              e.preventDefault();
              scrollToTarget('booklet');
            }}
          >
            Back to booklet
          </a>
        </div>
      </footer>
    </>
  );
}
