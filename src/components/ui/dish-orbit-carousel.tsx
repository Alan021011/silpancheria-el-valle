"use client";
// Adapted from "Food Menu Scroll Carousel" by Kedhareswer Naidu (MIT License),
// https://21st.dev/@kedhareswer/components/dish-orbit-carousel
// License text: LICENSE-dish-orbit-carousel.txt
// Dish orbit carousel, adapted for the diner's phone from a third-party React
// component supplied by the team (see README, "Third-party code").
// Kept: the orbit swap, the two-weight title wipe and the arc that changes colour.
// Changed: no scroll pinning (it trapped the page), no invented ratings, likes or
// chefs, no embedded font, phone-first layout with touch-sized controls, and the
// animation runs only when the dish changes, not on every data refresh.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { arcPath, arcRest, ARC_SWEEP, fitSize, stepDirection, wrapIndex } from "./dish-orbit-math";

export interface CarouselDish {
  id: string;
  /** Thin first title line. */
  title: string;
  /** Heavy second title line. */
  subtitle: string;
  /** Short name under the thumbnail. */
  label: string;
  eyebrow: string;
  image: string;
  /** Shown when `image` cannot be loaded. */
  fallback: string;
  alt: string;
  /** "cover" fills the frame; "contain" shows the whole picture. */
  fit: "cover" | "contain";
  /** Hex colour of the arc behind the dish. */
  accent: string;
  /** Units in the cart, shown on the thumbnail. */
  count?: number;
  /** Caption under the picture when the real image loads. */
  caption: string;
}

export interface DishOrbitCarouselProps {
  dishes: CarouselDish[];
  index: number;
  onIndexChange: (index: number) => void;
  labels: { region: string; previous: string; next: string; thumbnails: string; illustration: string };
  /** Price and order buttons of the current dish. */
  renderActions: (dish: CarouselDish) => ReactNode;
  /** Extra information; rendered for every dish so it can cross-fade. */
  renderDetails: (dish: CarouselDish) => ReactNode;
}

// Stage geometry in viewBox units. The plate sits near the top and turns around a
// point 217% of its size above it; the arc follows that circle. Kept short so the
// order buttons stay above the cart bar on a small phone.
const STAGE_W = 360;
const STAGE_H = 200;
const PLATE = 176;
const PLATE_TOP = 8;
const ORBIT_X = STAGE_W / 2;
const ORBIT_Y = PLATE_TOP - 2.17 * PLATE;
const ORBIT_R = PLATE_TOP + PLATE / 2 - ORBIT_Y;
const ARC_WIDTH = 90;
const SWING = 50; // degrees travelled around the pivot

const HIDE_RIGHT = "inset(0% 0% 0% 100%)";
const HIDE_LEFT = "inset(0% 100% 0% 0%)";
const SHOW = "inset(0% 0% 0% 0%)";

export function DishOrbitCarousel({ dishes, index, onIndexChange, labels, renderActions, renderDetails }: DishOrbitCarouselProps) {
  const n = dishes.length;
  const current = wrapIndex(index, n);
  const dish = dishes[current];
  // A string, so data refreshes that keep the same dishes do not restart the animation.
  const accents = dishes.map((d) => d.accent).join(",");
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  const orbits = useRef<(HTMLDivElement | null)[]>([]);
  const heads = useRef<(HTMLDivElement | null)[]>([]);
  const bodies = useRef<(HTMLDivElement | null)[]>([]);
  const arcRef = useRef<SVGPathElement | null>(null);
  const arc = useRef({ a0: 0, a1: 0 });
  const shown = useRef(-1);
  const direction = useRef<1 | -1>(1);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  // The swap. Every dish is in the DOM; only the outgoing and incoming ones move.
  useLayoutEffect(() => {
    const from = shown.current;
    const to = current;
    const parts = (i: number) => {
      const head = heads.current[i];
      const part = (name: string) => head?.querySelector(`[data-part="${name}"]`) ?? null;
      return { orbit: orbits.current[i], head, eye: part("eye"), t1: part("t1"), t2: part("t2"), body: bodies.current[i] };
    };
    const drawArc = () => arcRef.current?.setAttribute("d", arcPath(arc.current.a0, arc.current.a1, ORBIT_X, ORBIT_Y, ORBIT_R, ARC_WIDTH));
    const rest = arcRest(to);
    const tint = accents.split(",")[to] ?? "transparent";
    timeline.current?.progress(1).kill();
    const b = parts(to);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (from === -1 || from === to || still) {
      for (let i = 0; i < n; i++) {
        if (i === to) continue;
        const p = parts(i);
        gsap.set([p.orbit, p.head, p.body], { autoAlpha: 0 });
      }
      gsap.set([b.orbit, b.head, b.body, b.eye], { autoAlpha: 1, rotation: 0, y: 0 });
      gsap.set([b.t1, b.t2], { clipPath: SHOW });
      arc.current = { a0: rest[0], a1: rest[1] };
      drawArc();
      gsap.set(arcRef.current, { fill: tint });
      shown.current = to;
      return;
    }

    const a = parts(from);
    const d = direction.current;
    const tl = gsap.timeline();
    timeline.current = tl;
    // plate: out over the top on the orbit, the next one swings in from the far side
    tl.to(a.orbit, { rotation: SWING * d, duration: 0.5, ease: "power2.in" }, 0)
      .set(a.orbit, { autoAlpha: 0, rotation: 0 }, 0.5)
      .fromTo(b.orbit, { autoAlpha: 1, rotation: -SWING * d }, { rotation: 0, duration: 0.7, ease: "power3.out" }, 0.22);
    // title: thin line clips to the right, heavy line to the left, then the next wipes in
    tl.to(a.t1, { clipPath: HIDE_RIGHT, duration: 0.3, ease: "power2.in" }, 0)
      .to(a.t2, { clipPath: HIDE_LEFT, duration: 0.3, ease: "power2.in" }, 0.04)
      .to(a.eye, { autoAlpha: 0, duration: 0.2 }, 0)
      .set(a.head, { autoAlpha: 0 }, 0.36)
      .set(b.head, { autoAlpha: 1 }, 0.36)
      .fromTo(b.eye, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.4)
      .fromTo(b.t1, { clipPath: HIDE_RIGHT }, { clipPath: SHOW, duration: 0.5, ease: "power3.out" }, 0.4)
      .fromTo(b.t2, { clipPath: HIDE_LEFT }, { clipPath: SHOW, duration: 0.5, ease: "power3.out" }, 0.45);
    // details: cross-fade
    tl.to(a.body, { autoAlpha: 0, duration: 0.22, ease: "power1.in" }, 0).fromTo(
      b.body,
      { autoAlpha: 0, y: 8 },
      { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" },
      0.35,
    );
    // arc: stretches with the plates, then settles and takes the dish colour
    tl.to(arc.current, { a0: ARC_SWEEP[0], a1: ARC_SWEEP[1], duration: 0.45, ease: "power2.inOut", onUpdate: drawArc }, 0)
      .to(arc.current, { a0: rest[0], a1: rest[1], duration: 0.65, ease: "power3.out", onUpdate: drawArc }, 0.45)
      .to(arcRef.current, { fill: tint, duration: 0.8, ease: "power1.inOut" }, 0.1);
    shown.current = to;
  }, [current, n, accents]);

  useEffect(
    () => () => {
      timeline.current?.kill();
    },
    [],
  );

  const go = (to: number, dir?: 1 | -1) => {
    const next = wrapIndex(to, n);
    if (next === current) return;
    direction.current = dir ?? stepDirection(current, next, n);
    onIndexChange(next);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.4) go(current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  };

  const source = (d: CarouselDish) => (broken[d.image] ? d.fallback : d.image);
  const markBroken = (d: CarouselDish) => setBroken((b) => (b[d.image] ? b : { ...b, [d.image]: true }));

  if (!dish) return null;
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={labels.region}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(current + 1, 1);
        else if (e.key === "ArrowLeft") go(current - 1, -1);
      }}
    >
      <div className="grid grid-cols-5 gap-0.5 px-1" role="group" aria-label={labels.thumbnails}>
        {dishes.map((d, i) => (
          <button
            key={d.id}
            type="button"
            onClick={() => go(i)}
            aria-current={i === current ? "true" : undefined}
            className={`relative flex min-h-20 flex-col items-center gap-1 rounded-xl py-1.5 ${i === current ? "bg-white shadow-sm ring-2 ring-amber-900" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local files with a drawn fallback */}
            <img src={source(d)} onError={() => markBroken(d)} alt="" width={48} height={48} draggable={false} className={`h-12 w-12 rounded-lg bg-white ${d.fit === "cover" ? "object-cover" : "object-contain"}`} />
            <span className="w-full truncate text-center text-xs font-semibold tracking-tighter text-amber-950">{d.label}</span>
            {!!d.count && (
              <span className="num absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-xs font-bold text-white">{d.count}</span>
            )}
          </button>
        ))}
      </div>

      <div
        className="relative mt-1 touch-pan-y select-none overflow-hidden"
        style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} aria-hidden="true">
          <path ref={arcRef} opacity={0.45} />
        </svg>
        {dishes.map((d, i) => (
          <div
            key={d.id}
            ref={(el) => {
              orbits.current[i] = el;
            }}
            className="invisible absolute aspect-square will-change-transform"
            style={{
              left: `${(50 * (STAGE_W - PLATE)) / STAGE_W}%`,
              width: `${(100 * PLATE) / STAGE_W}%`,
              top: `${(100 * PLATE_TOP) / STAGE_H}%`,
              transformOrigin: "50% -217%",
            }}
            aria-hidden={i !== current}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local files with a drawn fallback */}
            <img
              src={source(d)}
              onError={() => markBroken(d)}
              alt={d.alt}
              draggable={false}
              className={`h-full w-full rounded-2xl bg-white shadow-[0_16px_22px_-6px_rgba(0,0,0,0.28)] ${d.fit === "cover" ? "object-cover" : "object-contain"}`}
            />
          </div>
        ))}
        {(["previous", "next"] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => (side === "next" ? go(current + 1, 1) : go(current - 1, -1))}
            aria-label={labels[side]}
            className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-amber-950 shadow ${side === "next" ? "right-2" : "left-2"}`}
          >
            {side === "next" ? <ChevronRight size={22} aria-hidden /> : <ChevronLeft size={22} aria-hidden />}
          </button>
        ))}
      </div>
      <p className="px-4 text-center text-xs text-stone-600">{broken[dish.image] ? labels.illustration : dish.caption}</p>

      <div className="relative h-[5.25rem]" aria-live="polite">
        {dishes.map((d, i) => (
          <div
            key={d.id}
            ref={(el) => {
              heads.current[i] = el;
            }}
            className="invisible absolute inset-0 px-4 text-center"
            aria-hidden={i !== current}
          >
            <p data-part="eye" className="text-xs font-semibold text-amber-800">
              {d.eyebrow}
            </p>
            <h2 className="uppercase leading-none text-amber-950">
              <span data-part="t1" className="mt-1 block whitespace-nowrap font-extralight" style={{ fontSize: fitSize(d.title.length, 26, 320, 0.62) }}>
                {d.title}
              </span>
              <span data-part="t2" className="mt-1 block whitespace-nowrap font-extrabold tracking-tight" style={{ fontSize: fitSize(d.subtitle.length, 34, 320, 0.68) }}>
                {d.subtitle}
              </span>
            </h2>
          </div>
        ))}
      </div>

      <div className="px-4">{renderActions(dish)}</div>

      <div className="mt-3 grid px-4">
        {dishes.map((d, i) => (
          <div
            key={d.id}
            ref={(el) => {
              bodies.current[i] = el;
            }}
            className="invisible col-start-1 row-start-1"
            aria-hidden={i !== current}
          >
            {renderDetails(d)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default DishOrbitCarousel;
