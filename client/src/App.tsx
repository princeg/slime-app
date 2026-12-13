import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Slime = ApiResponse<typeof api, "listSlimes">["slimes"][number];
type SlimeType = Slime["slimeType"];
type BottleShape = Slime["bottleShape"];
type MixIn = { id: string; scoops: number };
type View = "make" | "shelf" | "play";
type PlayAnim = "poke" | "squish" | "stretch" | "bounce" | "bubble";

/* ------------------------------ catalog ------------------------------ */

const COLORS: { name: string; hex: string }[] = [
  { name: "Bubblegum Pink", hex: "#ff5da2" },
  { name: "Cherry Red", hex: "#ff4757" },
  { name: "Orange Soda", hex: "#ff8c42" },
  { name: "Sunny Yellow", hex: "#ffd93d" },
  { name: "Lime Green", hex: "#7ed321" },
  { name: "Mint", hex: "#2ee6a8" },
  { name: "Sky Blue", hex: "#4cc9f0" },
  { name: "Ocean Blue", hex: "#4361ee" },
  { name: "Grape Purple", hex: "#9b5de5" },
  { name: "Lavender", hex: "#c77dff" },
  { name: "Cocoa Brown", hex: "#a9744f" },
  { name: "Snow White", hex: "#eef2ff" },
];

const BOTTLE_COLORS: { name: string; hex: string }[] = [
  { name: "Pink", hex: "#ff5da2" },
  { name: "Purple", hex: "#9b5de5" },
  { name: "Blue", hex: "#4cc9f0" },
  { name: "Mint", hex: "#2ee6a8" },
  { name: "Yellow", hex: "#ffd93d" },
  { name: "Orange", hex: "#ff8c42" },
  { name: "Red", hex: "#ff4757" },
  { name: "Teal", hex: "#00b8a9" },
];

const SLIME_TYPES: { id: SlimeType; name: string; blurb: string }[] = [
  { id: "jelly", name: "Jelly", blurb: "wobbly + shiny" },
  { id: "fluffy", name: "Fluffy", blurb: "soft + puffy" },
  { id: "butter", name: "Butter", blurb: "smooth + swirly" },
  { id: "crystal", name: "Crystal", blurb: "clear + bubbly" },
];

const INGREDIENTS: { id: string; name: string; adjective: string }[] = [
  { id: "sparkles", name: "Glitter", adjective: "Glittery" },
  { id: "stars", name: "Stars", adjective: "Starry" },
  { id: "hearts", name: "Hearts", adjective: "Lovely" },
  { id: "sprinkles", name: "Sprinkles", adjective: "Rainbow" },
  { id: "beads", name: "Foam Beads", adjective: "Crunchy" },
  { id: "pearls", name: "Pearls", adjective: "Pearly" },
  { id: "sequins", name: "Sequins", adjective: "Shiny" },
  { id: "glow", name: "Glow Dust", adjective: "Glowing" },
  { id: "fruit", name: "Fruit Slices", adjective: "Fruity" },
  { id: "snow", name: "Snow Powder", adjective: "Snowy" },
];

const BOTTLE_SHAPES: { id: BottleShape; name: string }[] = [
  { id: "jar", name: "Round Jar" },
  { id: "tall", name: "Tall Bottle" },
  { id: "star", name: "Star Bottle" },
  { id: "heart", name: "Heart Bottle" },
];

const FUN_NAMES = [
  "Princess Sparkle", "Captain Squish", "Rainbow Blob", "Sir Wobbles",
  "Cupcake", "Moonbeam", "Jelly Bean", "Bubble Trouble", "Star Dust",
  "Gummy Bear", "Twinkle Toes", "Professor Goo", "Lollipop", "Squishy",
  "Dragon Snot", "Unicorn Dream", "Pudding", "Cosmic Goo",
];

/* ------------------------------ helpers ------------------------------ */

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (c: number) =>
    Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  const to = (c: number) => mix(c).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function colorName(hex: string): string {
  return COLORS.find((c) => c.hex === hex)?.name ?? "Rainbow";
}

function typeName(t: SlimeType): string {
  return SLIME_TYPES.find((s) => s.id === t)?.name ?? "Jelly";
}

function kindLabel(colorHex: string, type: SlimeType, mixIns: MixIn[]): string {
  const present = INGREDIENTS.filter((i) =>
    mixIns.some((m) => m.id === i.id && m.scoops > 0),
  );
  const adj = present[0]?.adjective;
  const base = `${colorName(colorHex)} ${typeName(type)} Slime`;
  return adj ? `${adj} ${base}` : base;
}

/** Deterministic sprinkle spots inside the blob, so mix-ins don't jump around. */
const SPOTS: { x: number; y: number; r: number }[] = (() => {
  let seed = 42;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const spots: { x: number; y: number; r: number }[] = [];
  while (spots.length < 140) {
    const x = 75 + rand() * 250;
    const y = 95 + rand() * 165;
    const dx = (x - 200) / 138;
    const dy = (y - 182) / 92;
    if (dx * dx + dy * dy < 0.8) spots.push({ x, y, r: rand() * 360 });
  }
  return spots;
})();

function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

const RAINBOW = ["#ff4757", "#ff8c42", "#ffd93d", "#7ed321", "#4cc9f0", "#9b5de5", "#ff5da2"];
const PASTELS = ["#ffd6e8", "#c3f0ff", "#fff3b0", "#d8f3dc", "#e5d4ff", "#ffe5d4"];

/** One little mix-in piece drawn at (x, y). */
function Particle({ id, x, y, i, rot }: { id: string; x: number; y: number; i: number; rot: number }) {
  const c = RAINBOW[i % RAINBOW.length] ?? "#ff5da2";
  switch (id) {
    case "sparkles":
      return (
        <path
          className="anim-twinkle"
          style={{ animationDelay: `${(i % 7) * 0.22}s` }}
          d={`M${x},${y - 8} L${x + 2.2},${y - 2.2} L${x + 8},${y} L${x + 2.2},${y + 2.2} L${x},${y + 8} L${x - 2.2},${y + 2.2} L${x - 8},${y} L${x - 2.2},${y - 2.2} Z`}
          fill={i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#ffd93d" : "#ffe29a"}
        />
      );
    case "stars":
      return <polygon points={starPoints(x, y, 9, 4)} fill={c} stroke="rgba(255,255,255,.7)" strokeWidth="1" />;
    case "hearts":
      return (
        <path
          transform={`translate(${x} ${y}) rotate(${rot % 40 - 20}) scale(0.62)`}
          d="M0,7 C-11,-3 -8,-13 0,-6 C8,-13 11,-3 0,7 Z"
          fill={i % 2 ? "#ff5da2" : "#ff8fab"}
          stroke="rgba(255,255,255,.6)"
          strokeWidth="1.4"
        />
      );
    case "sprinkles":
      return (
        <rect x={x - 7} y={y - 2.4} width="14" height="4.8" rx="2.4" fill={c}
          transform={`rotate(${rot} ${x} ${y})`} />
      );
    case "beads":
      return (
        <circle cx={x} cy={y} r="7.5" fill={PASTELS[i % PASTELS.length]}
          stroke="rgba(74,35,90,.18)" strokeWidth="1.4" />
      );
    case "pearls":
      return (
        <g>
          <circle cx={x} cy={y} r="6.5" fill="#fff7fd" stroke="#e3c8f2" strokeWidth="1.4" />
          <circle cx={x - 2} cy={y - 2.4} r="1.9" fill="#ffffff" />
        </g>
      );
    case "sequins":
      return (
        <ellipse cx={x} cy={y} rx="7" ry="5" fill={c} opacity="0.85"
          transform={`rotate(${rot} ${x} ${y})`} stroke="rgba(255,255,255,.8)" strokeWidth="1" />
      );
    case "glow":
      return (
        <g>
          <circle cx={x} cy={y} r="8" fill="#d9ff7a" opacity="0.35" />
          <circle cx={x} cy={y} r="3.2" fill="#eaffb0" className="anim-twinkle"
            style={{ animationDelay: `${(i % 5) * 0.3}s` }} />
        </g>
      );
    case "fruit":
      return (
        <g transform={`rotate(${rot} ${x} ${y})`}>
          <circle cx={x} cy={y} r="9" fill="#ffb703" stroke="#fb8500" strokeWidth="2.4" />
          <circle cx={x} cy={y} r="5.6" fill="#ffe8b3" />
          <path d={`M${x - 5.6},${y} H${x + 5.6} M${x},${y - 5.6} V${y + 5.6}`} stroke="#ffb703" strokeWidth="1.6" />
        </g>
      );
    case "snow":
      return (
        <g fill="#ffffff" opacity="0.95">
          <circle cx={x} cy={y} r="3.4" />
          <circle cx={x + 5} cy={y + 3} r="2.4" />
          <circle cx={x - 5} cy={y + 3.4} r="2.2" />
        </g>
      );
    default:
      return <circle cx={x} cy={y} r="4" fill={c} />;
  }
}

function IngredientIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 48 40" className="h-9 w-11" aria-hidden="true">
      <Particle id={id} x={13} y={14} i={1} rot={30} />
      <Particle id={id} x={30} y={11} i={3} rot={120} />
      <Particle id={id} x={22} y={27} i={5} rot={210} />
      <Particle id={id} x={38} y={26} i={0} rot={75} />
    </svg>
  );
}

/* ------------------------------ slime blob ------------------------------ */

type Landed = { id: string; x: number; y: number; rot: number; scale: number; i: number };

const INGREDIENT_CAP: Record<string, string> = {
  sparkles: "#f0b429",
  stars: "#9b5de5",
  hearts: "#ff5da2",
  sprinkles: "#ff4757",
  beads: "#4361ee",
  pearls: "#c77dff",
  sequins: "#00b8a9",
  glow: "#7ed321",
  fruit: "#ff8c42",
  snow: "#4cc9f0",
};

function blend(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => {
    const ca = (pa >> shift) & 255;
    const cb = (pb >> shift) & 255;
    return Math.round(ca + (cb - ca) * Math.min(1, Math.max(0, t)))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** Glass mixing bowl: back rim behind the contents, front glass over them. */
function BowlBack() {
  return (
    <g>
      <ellipse cx="200" cy="356" rx="128" ry="16" fill="#4a235a" opacity="0.16" />
      <path
        d="M30,262 L370,262 C358,334 302,368 200,368 C98,368 42,334 30,262 Z"
        fill="#bfe6f7"
      />
      <ellipse cx="200" cy="262" rx="170" ry="26" fill="#8fd0ef" />
      <ellipse cx="200" cy="260" rx="156" ry="21" fill="#6fb9e2" />
    </g>
  );
}

function BowlFront() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <g>
      <defs>
        <linearGradient id={`bowl${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cdeffb" stopOpacity="0.38" />
          <stop offset="55%" stopColor="#8fd0ef" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#4f9fd0" stopOpacity="0.48" />
        </linearGradient>
      </defs>
      <path
        d="M30,262 L370,262 C358,334 302,368 200,368 C98,368 42,334 30,262 Z"
        fill={`url(#bowl${uid})`}
      />
      <path
        d="M58,282 C66,318 92,342 128,352"
        fill="none" stroke="#ffffff" strokeWidth="13" strokeLinecap="round" opacity="0.45"
      />
      <path
        d="M330,284 C324,314 304,336 276,348"
        fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" opacity="0.30"
      />
      <ellipse cx="200" cy="262" rx="170" ry="26" fill="none"
        stroke="#5aa9d6" strokeWidth="6" opacity="0.9" />
      <path d="M38,254 A170,26 0 0 1 150,240" fill="none" stroke="#ffffff"
        strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      <polygon points={starPoints(200, 324, 16, 7)} fill="#ffd93d"
        stroke="#f0b429" strokeWidth="2" opacity="0.95" />
    </g>
  );
}

// Organic, asymmetric goo silhouette: domed top, bulging sides, puddle base.
const BLOB_BOWL_PATH =
  "M70,272 C54,226 66,182 104,156 C112,116 146,84 192,80 C228,72 264,92 278,124 C314,140 340,182 334,226 C348,248 340,270 316,278 C252,292 128,292 70,272 Z";
const BLOB_PUDDLE_PATH =
  "M48,288 C36,264 54,244 82,240 C74,206 94,174 124,158 C128,118 156,88 196,84 C230,74 264,92 276,120 C308,128 330,154 326,186 C352,198 362,228 346,250 C366,264 358,292 330,298 C262,310 104,310 48,288 Z";

function SlimeBlob({
  color,
  swirl,
  type,
  mixIns,
  inBowl,
  mixing,
  face = true,
  landed = [],
  formation = 1,
}: {
  color: string;
  swirl: string | null;
  type: SlimeType;
  mixIns: MixIn[];
  inBowl: boolean;
  mixing: boolean;
  face?: boolean;
  landed?: Landed[];
  formation?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const light = shade(color, 0.45);
  const pale = shade(color, 0.72);
  const dark = shade(color, -0.30);
  const deep = shade(color, -0.48);
  const hasGlow = mixIns.some((m) => m.id === "glow" && m.scoops > 0);
  const path = inBowl ? BLOB_BOWL_PATH : BLOB_PUDDLE_PATH;
  const matte = type === "fluffy";
  const bodyOpacity = type === "crystal" ? 0.52 : type === "jelly" ? 0.92 : 1;

  const particles: { id: string; spot: number }[] = [];
  let cursor = 0;
  for (const m of mixIns) {
    const per = m.id === "sparkles" || m.id === "glow" || m.id === "snow" ? 11 : 7;
    for (let s = 0; s < m.scoops * per; s++) {
      particles.push({ id: m.id, spot: (cursor * 37 + s * 13) % SPOTS.length });
    }
    cursor += 17;
  }

  const bubbles = type === "crystal" ? SPOTS.slice(2, 34) : type === "jelly" ? SPOTS.slice(6, 20) : SPOTS.slice(10, 18);

  return (
    <svg
      viewBox="0 0 400 380"
      className="h-full w-full"
      role="img"
      aria-label={`${kindLabel(color, type, mixIns)} in ${inBowl ? "a mixing bowl" : "a play mat"}`}
      style={hasGlow ? { filter: "drop-shadow(0 0 26px rgba(190,255,90,.75))" } : undefined}
    >
      <defs>
        <radialGradient id={`g${uid}`} cx="0.34" cy="0.22" r="0.95">
          <stop offset="0%" stopColor={pale} />
          <stop offset="34%" stopColor={light} />
          <stop offset="68%" stopColor={color} />
          <stop offset="92%" stopColor={dark} />
          <stop offset="100%" stopColor={deep} />
        </radialGradient>
        <linearGradient id={`gloss${uid}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="38%" stopColor="#ffffff" stopOpacity="0.10" />
          <stop offset="72%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor={deep} stopOpacity="0.28" />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <path d={path} />
        </clipPath>
        <filter id={`soft${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id={`soft2${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
        <path id={`p${uid}`} d={path} />
      </defs>

      {inBowl ? (
        <BowlBack />
      ) : (
        <g>
          <ellipse cx="200" cy="302" rx="172" ry="26" fill="rgba(155,93,229,.20)" />
          <ellipse cx="204" cy="300" rx="148" ry="19" fill="#4a235a" opacity="0.20"
            filter={`url(#soft${uid})`} />
        </g>
      )}

      <g
        className={mixing ? "anim-mixing" : "anim-wobble"}
        style={
          formation < 1
            ? { transform: `scale(${0.82 + formation * 0.18}, ${0.52 + formation * 0.48})`, transformOrigin: "50% 92%" }
            : undefined
        }
      >
        {/* spreading side lobes / tendrils */}
        {!inBowl && (
          <g fill={color} opacity={bodyOpacity}>
            <ellipse cx="62" cy="282" rx="44" ry="17" />
            <ellipse cx="340" cy="284" rx="42" ry="16" />
            <ellipse cx="118" cy="296" rx="52" ry="13" fill={dark} opacity="0.55" />
            <ellipse cx="292" cy="297" rx="48" ry="12" fill={dark} opacity="0.5" />
          </g>
        )}
        {matte &&
          [92, 132, 174, 218, 260, 300].map((x, i) => (
            <circle key={x} cx={x} cy={i % 2 ? 128 : 112} r="30" fill={light} opacity="0.9" />
          ))}
        <use href={`#p${uid}`} fill={`url(#g${uid})`} opacity={bodyOpacity} />
        <g clipPath={`url(#c${uid})`}>
          {/* inner depth: dark base + glowing core */}
          <use href={`#p${uid}`} fill={deep} opacity="0.42"
            transform="translate(0 26) scale(1 0.94)" filter={`url(#soft${uid})`} />
          <ellipse cx="182" cy="158" rx="112" ry="74" fill={pale} opacity={matte ? 0.25 : 0.42}
            filter={`url(#soft${uid})`} />
          {swirl && (
            <g fill="none" strokeLinecap="round">
              <g stroke={swirl} opacity="0.5" filter={`url(#soft2${uid})`}>
                <path d="M24,152 C104,106 196,188 286,138 C332,114 372,140 398,126" strokeWidth="34" />
                <path d="M16,228 C98,190 202,262 304,214 C348,194 378,214 400,202" strokeWidth="29" />
                <path d="M84,92 C158,62 252,98 326,72" strokeWidth="22" />
              </g>
              <g stroke={shade(swirl, 0.45)} opacity="0.55">
                <path d="M24,144 C104,100 196,180 286,131" strokeWidth="7" />
                <path d="M16,220 C98,184 202,254 304,207" strokeWidth="6" />
              </g>
            </g>
          )}
          {type === "butter" && (
            <g fill="none" strokeLinecap="round">
              <path d="M200,198 c-36,0 -55,-25 -46,-50 c8,-23 38,-31 56,-17 c17,13 15,40 -2,50 c-14,9 -34,2 -38,-13"
                stroke={light} strokeWidth="14" opacity="0.8" />
              <path d="M200,198 c-36,0 -55,-25 -46,-50 c8,-23 38,-31 56,-17"
                stroke={pale} strokeWidth="5" opacity="0.85" />
              <path d="M96,244 C150,224 250,224 308,242" stroke={dark} strokeWidth="9" opacity="0.35" />
            </g>
          )}
          {matte &&
            SPOTS.slice(0, 30).map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={13 + (i % 4) * 4} fill={i % 2 ? light : pale} opacity="0.38" />
            ))}
          {/* inner bubbles with their own tiny highlights */}
          {!matte &&
            bubbles.map((s, i) => {
              const r = 2.4 + (i % 5) * 1.5;
              return (
                <g key={i}>
                  <circle cx={s.x} cy={s.y} r={r} fill="rgba(255,255,255,.16)"
                    stroke="rgba(255,255,255,.55)" strokeWidth="1.1" />
                  <circle cx={s.x - r * 0.35} cy={s.y - r * 0.4} r={Math.max(0.8, r * 0.28)} fill="#ffffff" opacity="0.85" />
                </g>
              );
            })}
          {particles.map((p, i) => {
            const spot = SPOTS[p.spot] ?? { x: 200, y: 180, r: 0 };
            return <Particle key={i} id={p.id} x={spot.x} y={spot.y} i={i} rot={spot.r} />;
          })}
          {landed.map((p) => (
            <g key={`${p.id}-${p.i}`} transform={`translate(${p.x} ${p.y}) rotate(${p.rot}) scale(${p.scale})`}>
              <Particle id={p.id} x={0} y={0} i={p.i} rot={0} />
            </g>
          ))}
          {/* wet gloss over everything, so mix-ins look suspended in goo */}
          <use href={`#p${uid}`} fill={`url(#gloss${uid})`} opacity={matte ? 0.45 : 1} />
          {!matte && (
            <g>
              <ellipse cx="142" cy="116" rx="60" ry="19" fill="#ffffff" opacity="0.5"
                transform="rotate(-19 142 116)" filter={`url(#soft${uid})`} />
              <ellipse cx="128" cy="106" rx="24" ry="7.5" fill="#ffffff" opacity="0.9"
                transform="rotate(-19 128 106)" filter={`url(#soft2${uid})`} />
              <ellipse cx="306" cy="238" rx="30" ry="10" fill="#ffffff" opacity="0.28"
                transform="rotate(24 306 238)" filter={`url(#soft${uid})`} />
            </g>
          )}
        </g>
        {/* rim light along the top edge */}
        <use href={`#p${uid}`} fill="none" stroke="#ffffff" strokeWidth="4"
          opacity={matte ? 0.25 : 0.5} filter={`url(#soft2${uid})`}
          strokeDasharray="340 900" strokeDashoffset="-60" strokeLinecap="round" />
        <use href={`#p${uid}`} fill="none" stroke={deep} strokeWidth="3" opacity="0.35" />
        {/* gooey drips */}
        {inBowl ? (
          <g>
            <path d="M96,258 C88,282 90,302 100,310 C112,318 122,306 120,288 C119,274 112,262 108,254 Z"
              fill={color} opacity={bodyOpacity} />
            <path d="M292,256 C286,278 288,296 297,303 C308,310 317,299 315,283 C314,270 307,259 304,252 Z"
              fill={dark} opacity={bodyOpacity} />
            <path d="M99,268 C96,284 97,298 102,304" fill="none" stroke="#ffffff"
              strokeWidth="4" strokeLinecap="round" opacity="0.65" />
          </g>
        ) : (
          <g fill={color} opacity={bodyOpacity}>
            <circle cx="84" cy="292" r="12" />
            <circle cx="322" cy="294" r="10" />
            <ellipse cx="84" cy="288" rx="5" ry="3" fill="#ffffff" opacity="0.6" />
          </g>
        )}
        {face && formation > 0.55 && (
          <g>
            <ellipse cx="160" cy="184" rx="18" ry="9.5" fill="#ff8fab" opacity="0.55" />
            <ellipse cx="240" cy="184" rx="18" ry="9.5" fill="#ff8fab" opacity="0.55" />
            <g className="anim-blink">
              <ellipse cx="171" cy="167" rx="9.5" ry="13" fill="#2c1438" />
              <ellipse cx="229" cy="167" rx="9.5" ry="13" fill="#2c1438" />
              <circle cx="174.5" cy="161" r="3.6" fill="#ffffff" />
              <circle cx="232.5" cy="161" r="3.6" fill="#ffffff" />
              <circle cx="168" cy="172" r="1.7" fill="#ffffff" opacity="0.8" />
              <circle cx="226" cy="172" r="1.7" fill="#ffffff" opacity="0.8" />
            </g>
            <path d="M181,191 Q200,208 219,191" fill="none" stroke="#2c1438"
              strokeWidth="5.5" strokeLinecap="round" />
            <path d="M190,199 Q200,205 210,199 Q200,211 190,199 Z" fill="#ff8fab" opacity="0.85" />
          </g>
        )}
      </g>

      {inBowl && <BowlFront />}
    </svg>
  );
}

/** The bowl before it is slime: glue, water, color, magic, activator clumps. */
function LiquidBowl({
  glueAmt,
  waterAmt,
  color,
  colorAmt,
  swirl,
  type,
  stirAmt,
  stirAngle,
  activatorAmt,
  landed,
}: {
  glueAmt: number;
  waterAmt: number;
  color: string;
  colorAmt: number;
  swirl: string | null;
  type: SlimeType;
  stirAmt: number;
  stirAngle: number;
  activatorAmt: number;
  landed: Landed[];
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clear = type === "crystal";
  let liquid = clear ? "#eaf7ff" : "#fdfdff";
  if (waterAmt > 0) liquid = blend(liquid, "#bfe6f7", waterAmt * 0.45);
  if (colorAmt > 0) liquid = blend(liquid, color, colorAmt * (clear ? 0.75 : 0.94));
  const surfaceY = 262 - glueAmt * 8 - waterAmt * 14;
  const surfRx = 62 + glueAmt * 82;
  const opacity = clear ? 0.62 : 0.97;
  const clumps = Math.round(activatorAmt * 15);

  return (
    <svg viewBox="0 0 400 380" className="h-full w-full" role="img"
      aria-label="Mixing bowl with ingredients">
      <defs>
        <radialGradient id={`liq${uid}`} cx="0.38" cy="0.3" r="0.9">
          <stop offset="0%" stopColor={shade(liquid, 0.35)} />
          <stop offset="60%" stopColor={liquid} />
          <stop offset="100%" stopColor={shade(liquid, -0.22)} />
        </radialGradient>
        <clipPath id={`bowlclip${uid}`}>
          <path d="M42,262 L358,262 C348,326 296,358 200,358 C104,358 52,326 42,262 Z" />
        </clipPath>
        <filter id={`lsoft${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <BowlBack />
      {glueAmt > 0.02 && (
        <g>
          <g clipPath={`url(#bowlclip${uid})`}>
            <rect x="30" y={surfaceY} width="340" height="120" fill={`url(#liq${uid})`} opacity={opacity} />
            {/* color streaks that stir away */}
            {colorAmt > 0.05 && stirAmt < 1 && (
              <g transform={`rotate(${stirAngle} 200 ${surfaceY})`} opacity={0.75 * (1 - stirAmt)}>
                <path d={`M70,${surfaceY + 16} C140,${surfaceY - 8} 260,${surfaceY + 34} 332,${surfaceY + 8}`}
                  fill="none" stroke={color} strokeWidth="17" strokeLinecap="round" />
                <path d={`M92,${surfaceY + 40} C160,${surfaceY + 18} 250,${surfaceY + 56} 314,${surfaceY + 34}`}
                  fill="none" stroke={shade(color, 0.4)} strokeWidth="11" strokeLinecap="round" />
                {swirl && (
                  <path d={`M84,${surfaceY + 28} C150,${surfaceY + 4} 244,${surfaceY + 46} 322,${surfaceY + 22}`}
                    fill="none" stroke={swirl} strokeWidth="12" strokeLinecap="round" opacity="0.8" />
                )}
              </g>
            )}
            {SPOTS.slice(20, 34).map((s, i) => (
              <circle key={i} cx={70 + (s.x % 260)} cy={surfaceY + 18 + (s.y % 62)}
                r={2 + (i % 4)} fill="rgba(255,255,255,.5)" />
            ))}
          </g>
          {/* glue mound before water thins it */}
          {waterAmt < 0.6 && (
            <path
              d={`M${200 - surfRx},${surfaceY + 6} C${200 - surfRx * 0.72},${surfaceY - 34 - glueAmt * 22} ${200 - 40},${surfaceY - 52 - glueAmt * 26} 200,${surfaceY - 50 - glueAmt * 26} C${200 + 52},${surfaceY - 54 - glueAmt * 24} ${200 + surfRx * 0.74},${surfaceY - 30 - glueAmt * 20} ${200 + surfRx},${surfaceY + 6} C${200 + surfRx * 0.5},${surfaceY + 20} ${200 - surfRx * 0.5},${surfaceY + 20} ${200 - surfRx},${surfaceY + 6} Z`}
              fill={`url(#liq${uid})`} opacity={opacity} stroke="rgba(150,130,200,.4)" strokeWidth="2.5"
            />
          )}
          <ellipse cx="200" cy={surfaceY} rx={surfRx} ry="21" fill={shade(liquid, 0.22)} opacity={opacity} />
          <ellipse cx="152" cy={surfaceY - 6} rx="52" ry="9" fill="#ffffff" opacity="0.65"
            transform={`rotate(-6 152 ${surfaceY - 6})`} filter={`url(#lsoft${uid})`} />
          {/* activator clumps pulling together */}
          {clumps > 0 && (
            <g>
              {SPOTS.slice(0, clumps).map((s, i) => {
                const cx = 84 + (s.x % 232);
                const cy = surfaceY - 4 - (i % 4) * 9 - activatorAmt * 16;
                const r = 13 + (i % 4) * 5 + activatorAmt * 7;
                return (
                  <g key={i}>
                    <circle cx={cx} cy={cy} r={r} fill={i % 2 ? shade(liquid, 0.14) : liquid} opacity={opacity} />
                    <ellipse cx={cx - r * 0.34} cy={cy - r * 0.42} rx={r * 0.36} ry={r * 0.16}
                      fill="#ffffff" opacity="0.75" transform={`rotate(-20 ${cx} ${cy})`} />
                  </g>
                );
              })}
              <path d={`M96,${surfaceY - 26} C150,${surfaceY - 58 - activatorAmt * 26} 250,${surfaceY - 58 - activatorAmt * 26} 306,${surfaceY - 24}`}
                fill="none" stroke={liquid} strokeWidth="9" strokeLinecap="round" opacity="0.75" />
            </g>
          )}
          {landed.map((p) => (
            <g key={`${p.id}-${p.i}`} transform={`translate(${p.x} ${p.y}) rotate(${p.rot}) scale(${p.scale})`}>
              <Particle id={p.id} x={0} y={0} i={p.i} rot={0} />
            </g>
          ))}
        </g>
      )}
      <BowlFront />
    </svg>
  );
}

/* ------------------------------ pouring + sprinkling tools ------------------------------ */

type PourKind = "glue" | "water" | "activator" | "color";

const POUR_NOZZLE: Record<PourKind, { x: number; y: number }> = {
  glue: { x: 0, y: 56 },
  water: { x: -34, y: 34 },
  activator: { x: 0, y: 50 },
  color: { x: 0, y: 58 },
};

function PourBottle({
  kind,
  tint,
  x,
  y,
  tilt,
  shaking,
}: {
  kind: PourKind;
  tint: string;
  x: number;
  y: number;
  tilt: number;
  shaking: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <g className={shaking ? "anim-bottle-shake" : undefined}>
        <defs>
          <linearGradient id={`pb${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#f2ecfb" />
            <stop offset="100%" stopColor="#d9cfee" />
          </linearGradient>
        </defs>
        {kind === "glue" && (
          <g>
            <path d="M-34,-72 L34,-72 C42,-72 46,-64 46,-54 L46,6 C46,20 36,28 22,28 L-22,28 C-36,28 -46,20 -46,6 L-46,-54 C-46,-64 -42,-72 -34,-72 Z"
              fill={`url(#pb${uid})`} stroke="#c9b8e8" strokeWidth="3" />
            <rect x="-46" y="-34" width="92" height="44" fill="#ff8c42" />
            <text x="0" y="-14" textAnchor="middle" fontSize="19" fontWeight="900" fill="#ffffff">GLUE</text>
            <path d="M0,2 C-7,-6 -4,-13 0,-9 C4,-13 7,-6 0,2 Z" fill="#ffffff" opacity="0.9" />
            <path d="M-17,28 L17,28 L7,52 L-7,52 Z" fill="#ff8c42" stroke="#e56f1d" strokeWidth="2.5" />
            <rect x="-5" y="50" width="10" height="8" rx="3" fill="#e56f1d" />
            <rect x="-38" y="-66" width="11" height="84" rx="5.5" fill="#ffffff" opacity="0.65" />
          </g>
        )}
        {kind === "water" && (
          <g>
            <path d="M-6,-70 L38,-70 C50,-70 56,-60 56,-46 L56,22 C56,38 44,48 28,48 L-16,48 C-34,48 -44,36 -44,18 L-44,-18 C-44,-34 -36,-44 -24,-50 L-44,-58 C-52,-62 -48,-72 -38,-70 Z"
              fill="#bfe6f7" fillOpacity="0.75" stroke="#5aa9d6" strokeWidth="3.5" />
            <path d="M-44,2 C-16,-12 22,12 56,-2 L56,22 C56,38 44,48 28,48 L-16,48 C-34,48 -44,36 -44,18 Z"
              fill="#4cc9f0" opacity="0.75" />
            <path d="M40,-52 C58,-44 58,-8 42,4" fill="none" stroke="#5aa9d6" strokeWidth="9" strokeLinecap="round" />
            <text x="4" y="-28" textAnchor="middle" fontSize="16" fontWeight="900" fill="#1d6fa5">WATER</text>
            <rect x="-34" y="-62" width="10" height="66" rx="5" fill="#ffffff" opacity="0.7" />
            <circle cx="-8" cy="26" r="4" fill="#ffffff" opacity="0.8" />
            <circle cx="16" cy="34" r="3" fill="#ffffff" opacity="0.8" />
          </g>
        )}
        {kind === "activator" && (
          <g>
            <path d="M-28,-58 L28,-58 C36,-58 40,-50 40,-40 L40,8 C40,20 31,27 19,27 L-19,27 C-31,27 -40,20 -40,8 L-40,-40 C-40,-50 -36,-58 -28,-58 Z"
              fill="#e5d4ff" stroke="#9b5de5" strokeWidth="3" />
            <rect x="-40" y="-30" width="80" height="40" fill="#9b5de5" />
            <polygon points={starPoints(0, -10, 13, 5.6)} fill="#ffd93d" />
            <text x="0" y="22" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#6d28b8">ACTIVATOR</text>
            <path d="M-14,27 L14,27 L5,47 L-5,47 Z" fill="#6d28b8" />
            <rect x="-4" y="45" width="8" height="7" rx="3" fill="#4a1d80" />
            <rect x="-32" y="-52" width="9" height="70" rx="4.5" fill="#ffffff" opacity="0.65" />
          </g>
        )}
        {kind === "color" && (
          <g>
            <ellipse cx="0" cy="-62" rx="17" ry="14" fill="#3d1d4e" />
            <rect x="-13" y="-52" width="26" height="14" rx="4" fill="#3d1d4e" />
            <path d="M-24,-38 L24,-38 C31,-38 35,-31 35,-22 L35,16 C35,27 27,33 16,33 L-16,33 C-27,33 -35,27 -35,16 L-35,-22 C-35,-31 -31,-38 -24,-38 Z"
              fill={tint} stroke={shade(tint, -0.3)} strokeWidth="3" />
            <rect x="-35" y="-16" width="70" height="30" fill="#ffffff" opacity="0.92" />
            <circle cx="0" cy="-1" r="9" fill={tint} />
            <path d="M-4,33 L4,33 L2.4,56 L-2.4,56 Z" fill="#d9cfee" stroke="#a98fd0" strokeWidth="1.6" />
            <rect x="-28" y="-32" width="8" height="56" rx="4" fill="#ffffff" opacity="0.55" />
          </g>
        )}
      </g>
    </g>
  );
}

function ShakerBottle({
  ingredientId,
  x,
  y,
  tilt,
  shaking,
}: {
  ingredientId: string;
  x: number;
  y: number;
  tilt: number;
  shaking: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const cap = INGREDIENT_CAP[ingredientId] ?? "#ff5da2";
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <g className={shaking ? "anim-bottle-shake" : undefined}>
        <defs>
          <clipPath id={`sh${uid}`}>
            <rect x="-38" y="-84" width="76" height="98" rx="18" />
          </clipPath>
          <linearGradient id={`shg${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#fdf4ff" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#e7d8f7" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <g clipPath={`url(#sh${uid})`}>
          <rect x="-38" y="-84" width="76" height="98" fill={`url(#shg${uid})`} />
          <rect x="-38" y="-46" width="76" height="60" fill={shade(cap, 0.68)} opacity="0.85" />
          {SPOTS.slice(0, 16).map((s, i) => (
            <g key={i} transform={`translate(${-28 + (s.x % 56)} ${-38 + (s.y % 44)}) scale(0.55)`}>
              <Particle id={ingredientId} x={0} y={0} i={i} rot={s.r} />
            </g>
          ))}
          <rect x="-38" y="-84" width="76" height="34" fill="#ffffff" opacity="0.92" />
          {SPOTS.slice(4, 8).map((s, i) => (
            <g key={i} transform={`translate(${-24 + i * 16} -67) scale(0.6)`}>
              <Particle id={ingredientId} x={0} y={0} i={i + 2} rot={s.r} />
            </g>
          ))}
          <rect x="-30" y="-80" width="10" height="88" rx="5" fill="#ffffff" opacity="0.7" />
        </g>
        <rect x="-38" y="-84" width="76" height="98" rx="18" fill="none"
          stroke="#c9b8e8" strokeWidth="3.5" />
        <rect x="-31" y="14" width="62" height="27" rx="9" fill={cap} stroke={shade(cap, -0.25)} strokeWidth="2.5" />
        {[-20, -10, 0, 10, 20].map((lx) => (
          <line key={lx} x1={lx} y1="19" x2={lx} y2="36" stroke="rgba(255,255,255,.55)" strokeWidth="3" strokeLinecap="round" />
        ))}
        {[-18, -6, 6, 18].map((hx) => (
          <circle key={hx} cx={hx} cy="40" r="2.8" fill="#3d1d4e" opacity="0.75" />
        ))}
      </g>
    </g>
  );
}

function Spoon({ x, y, angle }: { x: number; y: number; angle: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none">
      <rect x="-5" y="-118" width="10" height="104" rx="5" fill="#c98a4b" />
      <rect x="-5" y="-118" width="4" height="104" rx="2" fill="#e8bc82" />
      <ellipse cx="0" cy="8" rx="21" ry="30" fill="#e0aa6e" stroke="#b97e3e" strokeWidth="2.5" />
      <ellipse cx="0" cy="8" rx="13" ry="21" fill="#c98a4b" opacity="0.65" />
      <ellipse cx="-5" cy="-2" rx="5" ry="10" fill="#ffffff" opacity="0.45" transform="rotate(-14)" />
    </g>
  );
}


/* ------------------------------ bottle ------------------------------ */

function Bottle({
  shape,
  bottleColor,
  slimeColor,
  swirl,
  mixIns,
  className,
}: {
  shape: BottleShape;
  bottleColor: string;
  slimeColor: string;
  swirl: string | null;
  mixIns: MixIn[];
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const body =
    shape === "jar" ? (
      <rect x="34" y="72" width="132" height="150" rx="30" />
    ) : shape === "tall" ? (
      <path d="M82,50 h36 v20 c30,12 44,32 44,64 v62 a26,26 0 0 1 -26,26 h-72 a26,26 0 0 1 -26,-26 v-62 c0,-32 14,-52 44,-64 Z" />
    ) : shape === "star" ? (
      <polygon points={starPoints(100, 152, 88, 45)} strokeLinejoin="round" />
    ) : (
      <path d="M100,224 C38,176 27,132 27,99 C27,66 51,47 76,47 C90,47 100,57 100,68 C100,57 110,47 124,47 C149,47 173,66 173,99 C173,132 162,176 100,224 Z" />
    );
  const lid =
    shape === "jar" ? (
      <rect x="44" y="36" width="112" height="40" rx="14" />
    ) : shape === "tall" ? (
      <rect x="76" y="16" width="48" height="36" rx="10" />
    ) : (
      <rect x="68" y="14" width="64" height="32" rx="11" />
    );
  const fillTop = shape === "tall" ? 116 : 102;

  const fillParticles: { id: string; i: number }[] = [];
  for (const m of mixIns) {
    for (let s = 0; s < Math.min(9, m.scoops * 4); s++) {
      fillParticles.push({ id: m.id, i: fillParticles.length });
    }
  }

  return (
    <svg viewBox="0 0 200 240" className={className} role="img"
      aria-label={`${BOTTLE_SHAPES.find((s) => s.id === shape)?.name ?? "Bottle"} of slime`}>
      <defs>
        <clipPath id={`b${uid}`}>{body}</clipPath>
        <radialGradient id={`s${uid}`} cx="0.34" cy="0.2" r="1">
          <stop offset="0%" stopColor={shade(slimeColor, 0.55)} />
          <stop offset="45%" stopColor={shade(slimeColor, 0.18)} />
          <stop offset="78%" stopColor={slimeColor} />
          <stop offset="100%" stopColor={shade(slimeColor, -0.32)} />
        </radialGradient>
        <linearGradient id={`lid${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={shade(bottleColor, 0.42)} />
          <stop offset="45%" stopColor={bottleColor} />
          <stop offset="100%" stopColor={shade(bottleColor, -0.3)} />
        </linearGradient>
        <linearGradient id={`glass${uid}`} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="38%" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="230" rx="62" ry="8" fill="#4a235a" opacity="0.16" />
      <g clipPath={`url(#b${uid})`}>
        <rect x="0" y="0" width="200" height="240" fill="#ffffff" opacity="0.4" />
        {/* gooey slime fill with a wavy, drippy surface */}
        <path
          d={`M0,${fillTop + 8} C24,${fillTop - 12} 44,${fillTop + 14} 68,${fillTop + 2} C86,${fillTop - 8} 96,${fillTop + 16} 114,${fillTop + 4} C138,${fillTop - 10} 162,${fillTop + 12} 200,${fillTop - 2} L200,240 L0,240 Z`}
          fill={`url(#s${uid})`}
        />
        <path
          d={`M0,${fillTop + 8} C24,${fillTop - 12} 44,${fillTop + 14} 68,${fillTop + 2} C86,${fillTop - 8} 96,${fillTop + 16} 114,${fillTop + 4} C138,${fillTop - 10} 162,${fillTop + 12} 200,${fillTop - 2}`}
          fill="none" stroke={shade(slimeColor, 0.6)} strokeWidth="5" strokeLinecap="round" opacity="0.9"
        />
        {swirl && (
          <g fill="none" strokeLinecap="round">
            <path d={`M0,${fillTop + 54} C50,${fillTop + 34} 112,${fillTop + 76} 200,${fillTop + 46}`}
              stroke={swirl} strokeWidth="24" opacity="0.5" />
            <path d={`M0,${fillTop + 46} C50,${fillTop + 28} 112,${fillTop + 66} 200,${fillTop + 38}`}
              stroke={shade(swirl, 0.45)} strokeWidth="5" opacity="0.6" />
          </g>
        )}
        {/* bubbles suspended in the goo */}
        {SPOTS.slice(8, 24).map((s, i) => {
          const cx = 34 + (s.x % 132);
          const cy = fillTop + 22 + (s.y % 88);
          const r = 2 + (i % 4) * 1.3;
          return (
            <g key={i}>
              <circle cx={cx} cy={cy} r={r} fill="rgba(255,255,255,.18)"
                stroke="rgba(255,255,255,.55)" strokeWidth="1" />
              <circle cx={cx - r * 0.35} cy={cy - r * 0.4} r={Math.max(0.7, r * 0.3)} fill="#ffffff" opacity="0.9" />
            </g>
          );
        })}
        {fillParticles.slice(0, 22).map((p, i) => {
          const s = SPOTS[(i * 23 + 7) % SPOTS.length] ?? { x: 100, y: 150, r: 0 };
          return (
            <g key={i}
              transform={`translate(${36 + (s.x % 128)} ${fillTop + 24 + (s.y % 84)}) scale(0.62)`}>
              <Particle id={p.id} x={0} y={0} i={p.i} rot={s.r} />
            </g>
          );
        })}
        <ellipse cx="76" cy={fillTop + 26} rx="34" ry="11" fill="#ffffff" opacity="0.4"
          transform={`rotate(-16 76 ${fillTop + 26})`} />
        {/* little face peeking through the glass */}
        <circle cx="84" cy={fillTop + 46} r="4.8" fill="#2c1438" />
        <circle cx="116" cy={fillTop + 46} r="4.8" fill="#2c1438" />
        <circle cx="85.6" cy={fillTop + 44.4} r="1.7" fill="#ffffff" />
        <circle cx="117.6" cy={fillTop + 44.4} r="1.7" fill="#ffffff" />
        <path d={`M90,${fillTop + 60} Q100,${fillTop + 69} 110,${fillTop + 60}`}
          fill="none" stroke="#2c1438" strokeWidth="3.4" strokeLinecap="round" />
        <rect x="0" y="0" width="200" height="240" fill={`url(#glass${uid})`} />
        <rect x="44" y="58" width="16" height="146" rx="8" fill="#ffffff" opacity="0.5"
          transform="rotate(4 52 130)" />
        <rect x="148" y="84" width="8" height="104" rx="4" fill="#ffffff" opacity="0.32"
          transform="rotate(-3 152 136)" />
      </g>
      <g fill="none" stroke={bottleColor} strokeWidth="6">{body}</g>
      <g fill={`url(#lid${uid})`}>{lid}</g>
      <g stroke="rgba(255,255,255,.5)" strokeWidth="3.4" strokeLinecap="round">
        {shape === "jar"
          ? [62, 80, 98, 116, 134].map((lx) => (
              <line key={lx} x1={lx} y1="44" x2={lx} y2="68" />
            ))
          : [86, 100, 114].map((lx) => (
              <line key={lx} x1={lx} y1={shape === "tall" ? 23 : 21} x2={lx} y2={shape === "tall" ? 45 : 39} />
            ))}
      </g>
      {(shape === "jar" || shape === "tall") && (
        <g>
          <rect x="62" y="178" width="76" height="34" rx="12" fill="#ffffff" opacity="0.94" />
          <path transform="translate(100 195) scale(1.15)"
            d="M0,7 C-11,-3 -8,-13 0,-6 C8,-13 11,-3 0,7 Z" fill={bottleColor} />
        </g>
      )}
    </svg>
  );
}


/* ------------------------------ play mode ------------------------------ */

/*
 * Play mode is ONE canvas soft-body slime, drawn fresh every frame.
 * (The old play screen reused the SVG blob with blur filters under a CSS
 * transform animation; iOS Safari ghosted a second copy of that filtered
 * SVG down over the buttons. A single canvas cannot duplicate itself, and
 * it lets the slime actually deform: poke dents that slowly fill back in,
 * squash-and-spread with gooey rebound, stretch with a thinning middle,
 * drag lag with a sticky strand to its puddle, and mix-ins that slosh
 * around inside as the body moves.)
 */

const PLAY_W = 400;
const PLAY_H = 380;
const PLAY_GROUND = 310;
const PLAY_RX = 132;
const PLAY_RY = 100;
const PLAY_REST_X = 200;
const PLAY_REST_Y = PLAY_GROUND - PLAY_RY * 0.97;

type PlayDent = { angle: number; depth: number; vel: number; hold: boolean; age: number };
type PlayDroplet = { x: number; y: number; vx: number; vy: number; r: number; life: number };
type PlayRing = { x: number; y: number; r: number; alpha: number };

type PlayState = {
  time: number;
  x: number; y: number; vx: number; vy: number;
  sx: number; sy: number; vsx: number; vsy: number;
  pinch: number; vpinch: number;
  lean: number; vlean: number;
  w2: number; vw2: number; w3: number; vw3: number;
  dents: PlayDent[];
  droplets: PlayDroplet[];
  rings: PlayRing[];
  bubble: { t: number; r: number; vr: number } | null;
  dragging: boolean;
  dragTarget: { x: number; y: number };
  grounded: boolean;
  puddleX: number;
  landCooldown: number;
  reduced: boolean;
};

function createPlayState(): PlayState {
  return {
    time: 0,
    // Plops down onto the mat when it comes out of the bottle.
    x: PLAY_REST_X, y: PLAY_REST_Y - 56, vx: 0, vy: 0,
    sx: 0.94, sy: 1.08, vsx: 0, vsy: 0,
    pinch: 0, vpinch: 0,
    lean: 0, vlean: 0,
    w2: 0, vw2: 0, w3: 0, vw3: 0,
    dents: [],
    droplets: [],
    rings: [],
    bubble: null,
    dragging: false,
    dragTarget: { x: PLAY_REST_X, y: PLAY_REST_Y },
    grounded: false,
    puddleX: PLAY_REST_X,
    landCooldown: 0,
    reduced:
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  };
}

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Map a point in slime-local space (center 0,0) to canvas space, deformed. */
function playTransform(s: PlayState, lx: number, ly: number): { x: number; y: number } {
  const pinchFactor = 1 - s.pinch * Math.exp(-Math.pow(lx / 78, 2));
  let x = s.x + lx * s.sx + s.lean * (-ly / PLAY_RY);
  let y = s.y + ly * pinchFactor * s.sy;
  // Sticky strand: the underside stretches back toward the puddle when lifted.
  if (s.y < PLAY_REST_Y - 8 && ly > 0) {
    const t = Math.pow(ly / PLAY_RY, 2) * Math.exp(-Math.pow(lx / 96, 2));
    y += (PLAY_REST_Y - s.y) * 0.52 * t;
    x += (s.puddleX - x) * 0.2 * t;
  }
  // Soft floor: the bottom spreads instead of clipping through the mat.
  if (y > PLAY_GROUND) {
    x += (x - s.x) * 0.07;
    y = PLAY_GROUND + (y - PLAY_GROUND) * 0.16;
  }
  return { x, y };
}

function playOutlinePoint(s: PlayState, theta: number): { x: number; y: number } {
  let r =
    1 +
    0.035 * Math.sin(2 * theta + 0.7) +
    0.022 * Math.sin(3 * theta - 1.1) +
    s.w2 * Math.sin(2 * theta + 0.6) +
    s.w3 * Math.sin(3 * theta - 0.9);
  if (!s.reduced) r += 0.007 * Math.sin(s.time * 2.1 + 2 * theta);
  for (const dent of s.dents) {
    const d = angleDiff(theta, dent.angle);
    r -= dent.depth * Math.exp(-(d * d) / (2 * 0.42 * 0.42));
    const opposite = angleDiff(theta, dent.angle + Math.PI);
    r += dent.depth * 0.32 * Math.exp(-(opposite * opposite) / (2 * 0.6 * 0.6));
  }
  // Superellipse-ish mound: full domed top, wide flat base — not an egg.
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const lx = Math.sign(cos) * Math.pow(Math.abs(cos), 0.72) * PLAY_RX * r;
  let ly =
    Math.sign(sin) *
    Math.pow(Math.abs(sin), sin < 0 ? 0.85 : 0.52) *
    PLAY_RY *
    r;
  if (ly < 0) {
    // Two soft humps along the top, like a real blob of slime settling.
    ly -= 10 * Math.exp(-Math.pow((lx - 26) / 58, 2)) + 5 * Math.exp(-Math.pow((lx + 66) / 50, 2));
  }
  return playTransform(s, lx, ly);
}

function drawPlayParticle(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  i: number,
  rot: number,
  scale: number,
  time: number,
) {
  const c = RAINBOW[i % RAINBOW.length] ?? "#ff5da2";
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  switch (id) {
    case "sparkles": {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 3.4 + i * 1.7);
      ctx.fillStyle = i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#ffd93d" : "#ffe29a";
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(2.2, -2.2); ctx.lineTo(8, 0); ctx.lineTo(2.2, 2.2);
      ctx.lineTo(0, 8); ctx.lineTo(-2.2, 2.2); ctx.lineTo(-8, 0); ctx.lineTo(-2.2, -2.2);
      ctx.closePath(); ctx.fill();
      break;
    }
    case "stars": {
      ctx.fillStyle = c;
      ctx.strokeStyle = "rgba(255,255,255,.7)";
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const rad = k % 2 === 0 ? 9 : 4;
        const a = (Math.PI / 5) * k - Math.PI / 2;
        const px = rad * Math.cos(a);
        const py = rad * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    }
    case "hearts": {
      ctx.fillStyle = i % 2 ? "#ff5da2" : "#ff8fab";
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.bezierCurveTo(-11, -3, -8, -13, 0, -6);
      ctx.bezierCurveTo(8, -13, 11, -3, 0, 7);
      ctx.fill();
      break;
    }
    case "sprinkles": {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(-7, -2.4, 14, 4.8, 2.4);
      ctx.fill();
      break;
    }
    case "beads": {
      ctx.fillStyle = PASTELS[i % PASTELS.length] ?? "#ffd6e8";
      ctx.strokeStyle = "rgba(74,35,90,.18)";
      ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    case "pearls": {
      ctx.fillStyle = "#fff7fd";
      ctx.strokeStyle = "#e3c8f2";
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-2, -2.4, 1.9, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "sequins": {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "glow": {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#d9ff7a";
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 2.6 + i);
      ctx.fillStyle = "#eaffb0";
      ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "fruit": {
      ctx.fillStyle = "#ffb703";
      ctx.strokeStyle = "#fb8500";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffe8b3";
      ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffb703";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5.6, 0); ctx.lineTo(5.6, 0); ctx.moveTo(0, -5.6); ctx.lineTo(0, 5.6);
      ctx.stroke();
      break;
    }
    case "snow": {
      ctx.fillStyle = "rgba(255,255,255,.95)";
      for (const [ox, oy, rr] of [[0, 0, 3.4], [5, 3, 2.4], [-5, 3.4, 2.2]] as const) {
        ctx.beginPath(); ctx.arc(ox, oy, rr, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    default: {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

type PlayParticleSim = {
  id: string; i: number; nx: number; ny: number; rot: number; scale: number;
  x: number; y: number; vx: number; vy: number; curRot: number; init: boolean;
};
type PlayBubbleSim = {
  nx: number; ny: number; r: number; phase: number;
  x: number; y: number; vx: number; vy: number; init: boolean;
};

function PlaySlime({
  color,
  swirl,
  type,
  mixIns,
  label,
  actionSignal,
  onPoke,
  onLand,
  onBubblePop,
}: {
  color: string;
  swirl: string | null;
  type: SlimeType;
  mixIns: MixIn[];
  label: string;
  actionSignal: { kind: PlayAnim; nonce: number } | null;
  onPoke: () => void;
  onLand: (impact: number) => void;
  onBubblePop: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<PlayState>(createPlayState());
  const callbacksRef = useRef({ onPoke, onLand, onBubblePop });
  callbacksRef.current = { onPoke, onLand, onBubblePop };
  const lastNonceRef = useRef<number | null>(null);
  const pointerRef = useRef<{
    id: number; startX: number; startY: number; downAt: number;
    moved: boolean; dent: PlayDent | null; grabDX: number; grabDY: number;
  } | null>(null);

  // Mix-ins and inner bubbles, anchored inside the body. Their simulated
  // positions spring after the anchors, so they slosh as the slime deforms.
  const particlesRef = useRef<PlayParticleSim[] | null>(null);
  if (!particlesRef.current) {
    const list: PlayParticleSim[] = [];
    let cursor = 0;
    for (const m of mixIns) {
      const per = m.id === "sparkles" || m.id === "glow" || m.id === "snow" ? 11 : 7;
      for (let k = 0; k < m.scoops * per && list.length < 72; k++) {
        const spot = SPOTS[(cursor * 37 + k * 13) % SPOTS.length] ?? { x: 200, y: 182, r: 0 };
        list.push({
          id: m.id, i: list.length,
          nx: (spot.x - 200) / 138, ny: (spot.y - 182) / 92,
          rot: (spot.r * Math.PI) / 180, scale: 0.8,
          x: 0, y: 0, vx: 0, vy: 0, curRot: 0, init: false,
        });
      }
      cursor += 17;
    }
    particlesRef.current = list;
  }
  const bubblesRef = useRef<PlayBubbleSim[] | null>(null);
  if (!bubblesRef.current) {
    const count = type === "crystal" ? 30 : type === "jelly" ? 15 : 8;
    bubblesRef.current = SPOTS.slice(2, 2 + count).map((spot, i) => ({
      nx: (spot.x - 200) / 138,
      ny: (spot.y - 182) / 92,
      r: 2.4 + (i % 5) * 1.5,
      phase: i * 1.37,
      x: 0, y: 0, vx: 0, vy: 0, init: false,
    }));
  }

  const addDent = (angle: number, strength: number, hold = false): PlayDent => {
    const s = stateRef.current;
    const dent: PlayDent = { angle, depth: 0.04, vel: strength, hold, age: 0 };
    s.dents = [...s.dents.filter((d) => d.hold || d.depth > 0.02).slice(-4), dent];
    return dent;
  };

  const spawnDroplets = (x: number, y: number, count: number, power: number) => {
    const s = stateRef.current;
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = power * (0.35 + Math.random() * 0.85);
      s.droplets.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - power * 0.55,
        r: 2.5 + Math.random() * 4.5,
        life: 0.9,
      });
    }
    s.droplets = s.droplets.slice(-46);
  };

  const triggerAction = (kind: PlayAnim) => {
    const s = stateRef.current;
    const soft = s.reduced ? 0.55 : 1;
    if (kind === "poke") {
      addDent(-Math.PI / 2 + (Math.random() - 0.5) * 0.95, 2.5 * soft);
      s.vsy -= 0.95 * soft;
      s.vw2 += 0.4 * soft;
    } else if (kind === "squish") {
      addDent(-Math.PI / 2, 3.1 * soft);
      s.vsy -= 2.75 * soft;
      s.vw3 += 0.55 * soft;
    } else if (kind === "stretch") {
      s.vsx += 3.05 * soft;
      s.vsy -= 1.85 * soft;
      s.vpinch += 2.5 * soft;
      s.vw2 -= 0.45 * soft;
    } else if (kind === "bounce") {
      s.grounded = false;
      s.vy = -595 * soft;
      s.vsy += 1.55 * soft;
      s.vsx -= 0.75 * soft;
      s.vw2 += 0.3 * soft;
    } else if (kind === "bubble") {
      s.bubble = { t: 0, r: 9, vr: 0 };
      s.vsy += 0.45 * soft;
    }
  };
  const triggerRef = useRef(triggerAction);
  triggerRef.current = triggerAction;

  // Buttons in the parent fire actions through this signal. The nonce guard
  // means one press = one action, and the canvas itself never remounts.
  useEffect(() => {
    if (!actionSignal || lastNonceRef.current === actionSignal.nonce) return;
    lastNonceRef.current = actionSignal.nonce;
    triggerRef.current(actionSignal.kind);
  }, [actionSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = stateRef.current;
    const particles = particlesRef.current ?? [];
    const bubbles = bubblesRef.current ?? [];
    const light = shade(color, 0.45);
    const pale = shade(color, 0.72);
    const dark = shade(color, -0.3);
    const deep = shade(color, -0.48);
    const matte = type === "fluffy";
    const bodyAlpha = type === "crystal" ? 0.55 : type === "jelly" ? 0.94 : 1;
    const hasGlow = mixIns.some((m) => m.id === "glow" && m.scoops > 0);
    let raf = 0;
    let last = performance.now();

    const step = (dt: number) => {
      s.time += dt;
      s.landCooldown = Math.max(0, s.landCooldown - dt);
      const sub = 2;
      const h = dt / sub;
      for (let n = 0; n < sub; n++) {
        // Squash springs with volume-preserving spread.
        s.vsy += (-95 * (s.sy - 1) - 7 * s.vsy) * h;
        s.sy = clampNum(s.sy + s.vsy * h, 0.34, 1.5);
        const sxTarget = clampNum(1 / Math.pow(Math.max(s.sy, 0.35), 0.62), 0.72, 1.62);
        s.vsx += (-85 * (s.sx - sxTarget) - 6.5 * s.vsx) * h;
        s.sx = clampNum(s.sx + s.vsx * h, 0.6, 1.85);
        const pinchTarget = clampNum((s.sx - 1.14) * 0.6, 0, 0.42);
        s.vpinch += (-80 * (s.pinch - pinchTarget) - 7 * s.vpinch) * h;
        s.pinch = clampNum(s.pinch + s.vpinch * h, -0.08, 0.5);
        const leanTarget = clampNum(s.vx * 0.00042, -26, 26);
        s.vlean += (-60 * (s.lean - leanTarget) - 8 * s.vlean) * h;
        s.lean += s.vlean * h;
        s.vw2 += (-55 * s.w2 - 2.6 * s.vw2) * h;
        s.w2 += s.vw2 * h;
        s.vw3 += (-105 * s.w3 - 3.4 * s.vw3) * h;
        s.w3 += s.vw3 * h;
        for (const dent of s.dents) {
          dent.age += h;
          const target = dent.hold ? 0.37 : 0;
          // Slow spring: the dent visibly fills back in over about a second.
          dent.vel += (-30 * (dent.depth - target) - 5.4 * dent.vel) * h;
          dent.depth = clampNum(dent.depth + dent.vel * h, -0.09, 0.46);
        }
        s.dents = s.dents.filter((d) => d.hold || d.age < 0.4 || Math.abs(d.depth) > 0.006 || Math.abs(d.vel) > 0.05);

        if (s.dragging) {
          // Spring toward the finger: the body lags, leans, and overshoots.
          s.vx += (52 * (s.dragTarget.x - s.x) - 10.5 * s.vx) * h;
          s.vy += (52 * (s.dragTarget.y - s.y) - 10.5 * s.vy) * h;
          s.x += s.vx * h;
          s.y += s.vy * h;
          s.grounded = false;
          if (s.dragTarget.y > PLAY_REST_Y + 6) s.vsy -= 5.5 * h; // pressed into the mat
        } else {
          s.vy += 1500 * h;
          s.vx += (-7 * (s.x - PLAY_REST_X) - 2.4 * s.vx) * h; // oozes back to center
          s.x += s.vx * h;
          s.y += s.vy * h;
          const groundY = PLAY_GROUND - PLAY_RY * s.sy * 0.97;
          if (s.y >= groundY && s.vy >= 0) {
            const impact = s.vy;
            s.y = groundY;
            if (impact > 150) {
              s.vsy -= Math.min(2.3, impact * 0.0037);
              s.vw2 += Math.min(0.85, impact * 0.0014);
              s.vw3 -= Math.min(0.6, impact * 0.001);
              if (impact > 400) spawnDroplets(s.x, PLAY_GROUND - 6, 9, 150);
              if (impact > 240 && s.landCooldown <= 0) {
                s.landCooldown = 0.45;
                callbacksRef.current.onLand(impact);
              }
            }
            if (impact > 385 && !s.reduced) {
              s.vy = -impact * 0.24;
              s.grounded = false;
            } else {
              s.vy = 0;
              s.grounded = true;
            }
          } else if (s.grounded) {
            s.y = groundY;
            s.vy = 0;
          }
        }
        s.x = clampNum(s.x, 96, 304);
        s.y = clampNum(s.y, 104, PLAY_GROUND - 26);
        s.puddleX += (s.x - s.puddleX) * Math.min(1, h * 7);
      }

      if (s.bubble) {
        s.bubble.t += dt;
        s.bubble.vr += (-46 * (s.bubble.r - 60) - 6.5 * s.bubble.vr) * dt;
        s.bubble.r += s.bubble.vr * dt;
        if (s.bubble.t >= 1.32) {
          const top = playTransform(s, 20, -PLAY_RY);
          const cy = top.y - s.bubble.r * 0.68;
          spawnDroplets(top.x, cy, 16, 190);
          s.rings.push({ x: top.x, y: cy, r: s.bubble.r * 0.8, alpha: 0.75 });
          s.bubble = null;
          s.vw2 += 0.55;
          s.vsy -= 0.5;
          callbacksRef.current.onBubblePop();
        }
      }
      for (const d of s.droplets) {
        d.vy += 1250 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
        if (d.y > PLAY_GROUND - 3) {
          d.y = PLAY_GROUND - 3;
          d.vy = 0;
          d.vx *= 0.7;
          d.life -= dt * 2.2;
        }
      }
      s.droplets = s.droplets.filter((d) => d.life > 0);
      for (const ring of s.rings) {
        ring.r += 150 * dt;
        ring.alpha -= 1.9 * dt;
      }
      s.rings = s.rings.filter((ring) => ring.alpha > 0);

      // Mix-ins slosh after their anchors inside the deforming body.
      for (const p of particles) {
        const anchor = playTransform(s, p.nx * PLAY_RX * 0.92, p.ny * PLAY_RY * 0.92);
        if (!p.init) {
          p.x = anchor.x; p.y = anchor.y; p.curRot = p.rot; p.init = true;
        }
        p.vx += (46 * (anchor.x - p.x) - 8 * p.vx) * dt;
        p.vy += (46 * (anchor.y - p.y) - 8 * p.vy) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.curRot += (p.rot + s.lean * 0.012 + s.w2 * 1.6 - p.curRot) * Math.min(1, dt * 6);
      }
      for (const b of bubbles) {
        if (!matte) {
          b.ny -= dt * (type === "crystal" ? 0.045 : 0.028);
          if (b.ny < -0.78) {
            b.ny = 0.78;
            b.nx = clampNum(b.nx * -0.7 + Math.sin(b.phase + s.time) * 0.2, -0.8, 0.8);
            b.init = false;
          }
        }
        const anchor = playTransform(
          s,
          b.nx * PLAY_RX * 0.9 + Math.sin(s.time * 1.8 + b.phase) * 2.5,
          b.ny * PLAY_RY * 0.9,
        );
        if (!b.init) {
          b.x = anchor.x; b.y = anchor.y; b.init = true;
        }
        b.vx += (72 * (anchor.x - b.x) - 10 * b.vx) * dt;
        b.vy += (72 * (anchor.y - b.y) - 10 * b.vy) * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
    };

    const outlinePath = () => {
      const pts: { x: number; y: number }[] = [];
      const N = 72;
      for (let i = 0; i < N; i++) pts.push(playOutlinePoint(s, (i / N) * Math.PI * 2));
      ctx.beginPath();
      const first = pts[0] ?? { x: s.x, y: s.y };
      const lastPt = pts[N - 1] ?? first;
      ctx.moveTo((first.x + lastPt.x) / 2, (first.y + lastPt.y) / 2);
      for (let i = 0; i < N; i++) {
        const p = pts[i] ?? first;
        const next = pts[(i + 1) % N] ?? first;
        ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
      }
      ctx.closePath();
      return pts;
    };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (cw > 0 && (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr))) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      ctx.setTransform(canvas.width / PLAY_W, 0, 0, canvas.height / PLAY_H, 0, 0);
      ctx.clearRect(0, 0, PLAY_W, PLAY_H);

      const heightAbove = clampNum(PLAY_REST_Y - s.y, 0, 190);
      // Mat + contact shadow (shrinks and fades as the slime lifts).
      ctx.fillStyle = "rgba(155,93,229,.16)";
      ctx.beginPath();
      ctx.ellipse(200, PLAY_GROUND + 8, 172, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(74,35,90,${0.22 - heightAbove * 0.0007})`;
      ctx.beginPath();
      ctx.ellipse(
        s.puddleX, PLAY_GROUND + 6,
        PLAY_RX * s.sx * (1.04 - heightAbove * 0.0016),
        17 - heightAbove * 0.035,
        0, 0, Math.PI * 2,
      );
      ctx.fill();
      // Puddle the slime spreads into — one connected mass with the body.
      const puddleScale = clampNum(1 - heightAbove / 150, 0.12, 1);
      if (puddleScale > 0.14) {
        ctx.globalAlpha = 0.34 * puddleScale + 0.1;
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(s.puddleX, PLAY_GROUND - 1, PLAY_RX * s.sx * 0.98 * puddleScale, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.35 * puddleScale;
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.ellipse(s.puddleX - 34 * s.sx, PLAY_GROUND - 4, 40 * s.sx * puddleScale, 5, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (matte) {
        // Fluffy puffs along the top silhouette.
        ctx.fillStyle = light;
        ctx.globalAlpha = 0.92;
        for (let i = 0; i < 9; i++) {
          const theta = Math.PI + (i / 8) * Math.PI;
          const p = playOutlinePoint(s, theta);
          ctx.beginPath();
          ctx.arc(p.x, p.y + 8, 25 - Math.abs(i - 4) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      const pts = outlinePath();
      const grad = ctx.createRadialGradient(
        s.x - 52 * s.sx, s.y - 66 * s.sy, 18,
        s.x, s.y, PLAY_RX * 1.45,
      );
      grad.addColorStop(0, shade(color, 0.58));
      grad.addColorStop(0.34, light);
      grad.addColorStop(0.68, color);
      grad.addColorStop(0.92, dark);
      grad.addColorStop(1, deep);
      ctx.save();
      if (hasGlow) {
        ctx.shadowColor = "rgba(190,255,90,.8)";
        ctx.shadowBlur = 26;
      }
      ctx.globalAlpha = bodyAlpha;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      ctx.save();
      outlinePath();
      ctx.clip();
      // Inner depth: dark base, glowing core.
      ctx.globalAlpha = 0.27;
      ctx.fillStyle = deep;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + PLAY_RY * s.sy * 1.08, PLAY_RX * s.sx * 1.12, PLAY_RY * s.sy * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = matte ? 0.22 : 0.4;
      ctx.fillStyle = pale;
      ctx.beginPath();
      ctx.ellipse(s.x - 16, s.y - 26 * s.sy, 108 * s.sx, 68 * s.sy, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (swirl) {
        ctx.lineCap = "round";
        for (const [ly, width, alpha, col] of [
          [-34, 32, 0.48, swirl],
          [34, 27, 0.44, swirl],
          [-40, 6, 0.55, shade(swirl, 0.45)],
          [27, 5, 0.5, shade(swirl, 0.45)],
        ] as const) {
          const a = playTransform(s, -PLAY_RX - 24, ly + 18);
          const b = playTransform(s, -40, ly - 22);
          const c2 = playTransform(s, 58, ly + 24);
          const d = playTransform(s, PLAY_RX + 24, ly - 12);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = width * s.sy;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.bezierCurveTo(b.x, b.y, c2.x, c2.y, d.x, d.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (type === "butter") {
        ctx.lineCap = "round";
        for (const [width, alpha, col] of [[13, 0.75, light], [4.5, 0.85, pale]] as const) {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = width;
          ctx.beginPath();
          for (let i = 0; i <= 44; i++) {
            const t = i / 44;
            const a = t * Math.PI * 3.4;
            const rr = 6 + t * 52;
            const p = playTransform(s, Math.cos(a) * rr, 8 + Math.sin(a) * rr * 0.72);
            if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (matte) {
        ctx.fillStyle = pale;
        for (let i = 0; i < 22; i++) {
          const spot = SPOTS[i * 3] ?? { x: 200, y: 182, r: 0 };
          const p = playTransform(s, (spot.x - 200) * 0.92, (spot.y - 182) * 0.92);
          ctx.globalAlpha = 0.3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 13 + (i % 4) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Bubbles suspended in the goo, drifting upward.
      if (!matte) {
        for (const b of bubbles) {
          ctx.fillStyle = "rgba(255,255,255,.16)";
          ctx.strokeStyle = "rgba(255,255,255,.55)";
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,.9)";
          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.4, Math.max(0.8, b.r * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const p of particles) {
        drawPlayParticle(ctx, p.id, p.x, p.y, p.i, p.curRot, p.scale, s.time);
      }

      // Dent shading so a poke reads as a real hollow.
      for (const dent of s.dents) {
        if (dent.depth <= 0.03) continue;
        const edge = playTransform(
          s,
          Math.cos(dent.angle) * PLAY_RX * (1 - dent.depth * 0.55),
          Math.sin(dent.angle) * PLAY_RY * (1 - dent.depth * 0.55),
        );
        const dg = ctx.createRadialGradient(edge.x, edge.y, 2, edge.x, edge.y, 46);
        dg.addColorStop(0, `rgba(44,20,56,${0.34 * Math.min(1, dent.depth * 2.6)})`);
        dg.addColorStop(1, "rgba(44,20,56,0)");
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(edge.x, edge.y, 46, 0, Math.PI * 2); ctx.fill();
      }

      // Wet gloss over everything, highlight sliding as the body deforms.
      const gloss = ctx.createLinearGradient(s.x - 90, s.y - PLAY_RY * s.sy, s.x + 40, s.y + PLAY_RY * s.sy);
      gloss.addColorStop(0, "rgba(255,255,255,.42)");
      gloss.addColorStop(0.38, "rgba(255,255,255,.08)");
      gloss.addColorStop(0.72, "rgba(255,255,255,0)");
      gloss.addColorStop(1, "rgba(44,20,56,.20)");
      ctx.globalAlpha = matte ? 0.45 : 1;
      ctx.fillStyle = gloss;
      ctx.fillRect(s.x - PLAY_RX * 2, s.y - PLAY_RY * 2, PLAY_RX * 4, PLAY_RY * 4);
      ctx.globalAlpha = 1;
      if (!matte) {
        const hl = playTransform(s, -56 - s.vx * 0.03, -64);
        ctx.save();
        ctx.translate(hl.x, hl.y);
        ctx.rotate(-0.34 + s.lean * 0.005);
        ctx.fillStyle = "rgba(255,255,255,.38)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 41 * clampNum(s.sx, 0.7, 1.4), 11.5 * clampNum(s.sy, 0.55, 1.25), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.88)";
        ctx.beginPath();
        ctx.ellipse(-10, -3, 16, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        const hl2 = playTransform(s, 96, 44);
        ctx.fillStyle = "rgba(255,255,255,.26)";
        ctx.beginPath();
        ctx.ellipse(hl2.x, hl2.y, 28, 9, 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Rim light along the top edge + soft outline.
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(255,255,255,${matte ? 0.25 : 0.5})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      let rimStarted = false;
      for (let i = 0; i < pts.length; i++) {
        const theta = (i / pts.length) * Math.PI * 2;
        if (Math.sin(theta) > -0.25) { rimStarted = false; continue; }
        const p = pts[i] ?? { x: s.x, y: s.y };
        if (!rimStarted) { ctx.moveTo(p.x, p.y); rimStarted = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      outlinePath();
      ctx.strokeStyle = deep;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Face, carried along by the deformation.
      const blink = s.time % 4.2 > 4.06 ? 0.12 : 1;
      const eyeL = playTransform(s, -29, -30);
      const eyeR = playTransform(s, 29, -30);
      const cheekL = playTransform(s, -44, -11);
      const cheekR = playTransform(s, 44, -11);
      ctx.fillStyle = "rgba(255,143,171,.55)";
      for (const cheek of [cheekL, cheekR]) {
        ctx.beginPath();
        ctx.ellipse(cheek.x, cheek.y, 17 * clampNum(s.sx, 0.75, 1.35), 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const surprised = (!s.grounded && Math.abs(s.vy) > 260) || s.dents.some((d) => d.depth > 0.27) || s.bubble !== null;
      for (const eye of [eyeL, eyeR]) {
        ctx.fillStyle = "#2c1438";
        ctx.beginPath();
        ctx.ellipse(eye.x, eye.y, 9.5 * clampNum(s.sx, 0.8, 1.3), 13 * clampNum(s.sy, 0.6, 1.2) * blink, 0, 0, Math.PI * 2);
        ctx.fill();
        if (blink > 0.5) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(eye.x + 3.5, eye.y - 5, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.arc(eye.x - 3, eye.y + 4.5, 1.7, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      const mouth = playTransform(s, 0, -4);
      if (surprised) {
        ctx.fillStyle = "#2c1438";
        ctx.beginPath();
        ctx.ellipse(mouth.x, mouth.y + 5, 8, 10.5 * clampNum(s.sy, 0.65, 1.2), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,143,171,.9)";
        ctx.beginPath();
        ctx.ellipse(mouth.x, mouth.y + 10, 5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = "#2c1438";
        ctx.lineWidth = 5.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(mouth.x - 19 * clampNum(s.sx, 0.8, 1.3), mouth.y);
        ctx.quadraticCurveTo(mouth.x, mouth.y + 17 * clampNum(s.sy, 0.6, 1.2), mouth.x + 19 * clampNum(s.sx, 0.8, 1.3), mouth.y);
        ctx.stroke();
      }

      // Blown bubble, wobbling on top of the slime.
      if (s.bubble) {
        const top = playTransform(s, 20, -PLAY_RY);
        const wob = 1 + Math.sin(s.time * 13) * 0.035;
        const r = Math.max(4, s.bubble.r * wob);
        const cx = top.x + Math.sin(s.time * 5.2) * 3;
        const cy = top.y - r * 0.68;
        ctx.fillStyle = "rgba(185,225,250,.24)";
        ctx.strokeStyle = "rgba(105,160,215,.9)";
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.82, r * 0.42, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(cx - r * 0.36, cy - r * 0.42);
        ctx.rotate(-0.42);
        ctx.fillStyle = "rgba(255,255,255,.75)";
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.34, r * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const ring of s.rings) {
        ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, ring.alpha)})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
      }
      for (const d of s.droplets) {
        ctx.globalAlpha = clampNum(d.life, 0, 1);
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.75)";
        ctx.beginPath(); ctx.arc(d.x - d.r * 0.35, d.y - d.r * 0.4, d.r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = clampNum((now - last) / 1000, 0.001, 0.033);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // The parent keys this component by slime id, so props are fixed per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toPlayCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * PLAY_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * PLAY_H,
    };
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className="block h-full w-full touch-none select-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const pos = toPlayCoords(e);
        const s = stateRef.current;
        const angle = Math.atan2((pos.y - s.y) / PLAY_RY, (pos.x - s.x) / PLAY_RX);
        const dent = addDent(angle, 2.3, true);
        s.vsy -= 0.55;
        s.dragTarget = { x: s.x, y: s.y };
        pointerRef.current = {
          id: e.pointerId,
          startX: pos.x, startY: pos.y,
          downAt: Date.now(),
          moved: false,
          dent,
          grabDX: s.x - pos.x,
          grabDY: s.y - pos.y,
        };
      }}
      onPointerMove={(e) => {
        const pointer = pointerRef.current;
        if (!pointer || pointer.id !== e.pointerId) return;
        const pos = toPlayCoords(e);
        const s = stateRef.current;
        if (!pointer.moved && Math.hypot(pos.x - pointer.startX, pos.y - pointer.startY) > 13) {
          pointer.moved = true;
          if (pointer.dent) pointer.dent.hold = false;
          s.dragging = true;
        }
        if (s.dragging) {
          s.dragTarget = {
            x: clampNum(pos.x + pointer.grabDX, 104, 296),
            y: clampNum(pos.y + pointer.grabDY, 112, PLAY_REST_Y + 16),
          };
        }
      }}
      onPointerUp={(e) => {
        const pointer = pointerRef.current;
        if (!pointer || pointer.id !== e.pointerId) return;
        pointerRef.current = null;
        const s = stateRef.current;
        if (pointer.dent) pointer.dent.hold = false;
        if (s.dragging) {
          s.dragging = false;
          s.vx = clampNum(s.vx, -520, 520);
          s.vy = clampNum(s.vy, -520, 520);
          s.vw2 += clampNum(Math.abs(s.vx) * 0.0009, 0, 0.5);
        } else if (Date.now() - pointer.downAt < 900) {
          callbacksRef.current.onPoke();
        }
      }}
      onPointerCancel={() => {
        const pointer = pointerRef.current;
        pointerRef.current = null;
        const s = stateRef.current;
        if (pointer?.dent) pointer.dent.hold = false;
        s.dragging = false;
      }}
    />
  );
}

/* ------------------------------ sounds ------------------------------ */

/*
 * iPad / iOS audio needs three things desktop browsers don't:
 * 1. Older Safari only exposes webkitAudioContext.
 * 2. The context starts "suspended" and only unlocks inside a tap, so we
 *    unlock on the first pointer/touch anywhere — sounds fired later from
 *    timers (mix finish, bottle chime) then still play.
 * 3. Web Audio uses the "ambient" audio session, which the iPad's silent
 *    switch mutes. Asking for a "playback" session (and looping a silent
 *    media element as a fallback for older iOS) makes the music and sound
 *    effects audible even with the silent switch on, like a video would be.
 */

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

function resumeContext(ctx: AudioContext) {
  try {
    // Older Safari's resume() returns undefined instead of a promise.
    const p = ctx.resume() as Promise<void> | undefined;
    p?.catch(() => undefined);
  } catch {
    /* best effort */
  }
}

// A one-second, effectively silent WAV (1-LSB samples) looped through a media
// element purely to move iOS into the playback audio session.
function silentLoopUrl(): string {
  const sampleRate = 8000;
  const frames = sampleRate;
  const buffer = new ArrayBuffer(44 + frames * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + frames * 2, true);
  writeText(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i++) view.setInt16(44 + i * 2, i % 2 === 0 ? 1 : -1, true);
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

// Cheerful C-major loop: melody over C – F – C – G, one eighth note per step.
const MUSIC_STEP_SECONDS = 0.27;
const MUSIC_MELODY: (number | null)[] = [
  72, null, 76, 79, 76, null, 72, null,
  77, null, 76, 72, 74, null, 72, null,
  72, null, 76, 79, 81, null, 79, 76,
  74, null, 71, 74, 72, null, null, null,
];
const MUSIC_BASS_ROOTS = [48, 53, 48, 55]; // C3 F3 C3 G3, one per bar

function midiHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function useSounds(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const silentRef = useRef<HTMLAudioElement | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const musicStepRef = useRef(0);
  const nextStepTimeRef = useRef(0);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const ensureContext = useCallback((): AudioContext | null => {
    try {
      const nav = navigator as AudioSessionNavigator;
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {
      /* older iOS: the silent loop below covers it */
    }
    if (!ctxRef.current) {
      const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.connect(ctx.destination);
        const musicGain = ctx.createGain();
        musicGain.connect(master);
        ctxRef.current = ctx;
        masterRef.current = master;
        musicGainRef.current = musicGain;
        ctx.onstatechange = () => {
          // iOS "interrupts" audio for calls, Siri, and app switches.
          if (ctx.state !== "running" && enabledRef.current && !document.hidden) {
            resumeContext(ctx);
          }
        };
      } catch {
        return null;
      }
    }
    return ctxRef.current;
  }, []);

  const startSilentLoop = useCallback(() => {
    try {
      if (!silentRef.current) {
        const el = new Audio(silentLoopUrl());
        el.loop = true;
        el.preload = "auto";
        el.setAttribute("playsinline", "");
        silentRef.current = el;
      }
      if (silentRef.current.paused) {
        // Older Safari's play() returns undefined instead of a promise.
        const p = silentRef.current.play() as Promise<void> | undefined;
        p?.catch(() => undefined);
      }
    } catch {
      /* best effort */
    }
  }, []);

  const scheduleNote = useCallback(
    (midi: number, at: number, dur: number, peak: number, type: OscillatorType) => {
      const ctx = ctxRef.current;
      const dest = musicGainRef.current;
      if (!ctx || !dest) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = midiHz(midi);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(gain).connect(dest);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    },
    [],
  );

  const startMusic = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || musicTimerRef.current !== null) return;
    if (musicGainRef.current) {
      musicGainRef.current.gain.cancelScheduledValues(ctx.currentTime);
      musicGainRef.current.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
    }
    nextStepTimeRef.current = Math.max(nextStepTimeRef.current, ctx.currentTime + 0.06);
    const tick = () => {
      if (!enabledRef.current) return;
      // After a long suspend/interruption, don't burst-schedule the backlog.
      if (nextStepTimeRef.current < ctx.currentTime - 0.1) {
        nextStepTimeRef.current = ctx.currentTime + 0.06;
      }
      while (nextStepTimeRef.current < ctx.currentTime + 0.55) {
        const step = musicStepRef.current;
        const at = nextStepTimeRef.current;
        const melody = MUSIC_MELODY[step % MUSIC_MELODY.length];
        if (melody != null) {
          scheduleNote(melody, at, MUSIC_STEP_SECONDS * 1.9, 0.05, "triangle");
        }
        if (step % 8 === 0 || step % 8 === 4) {
          const root = MUSIC_BASS_ROOTS[Math.floor(step / 8) % MUSIC_BASS_ROOTS.length] ?? 48;
          scheduleNote(step % 8 === 0 ? root : root + 7, at, MUSIC_STEP_SECONDS * 3.4, 0.055, "sine");
        }
        musicStepRef.current = step + 1;
        nextStepTimeRef.current = at + MUSIC_STEP_SECONDS;
      }
    };
    tick();
    musicTimerRef.current = window.setInterval(tick, 200);
  }, [scheduleNote]);

  const stopMusic = useCallback(() => {
    if (musicTimerRef.current !== null) {
      window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
    }
    const ctx = ctxRef.current;
    if (ctx && musicGainRef.current) {
      musicGainRef.current.gain.cancelScheduledValues(ctx.currentTime);
      musicGainRef.current.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    }
    nextStepTimeRef.current = 0;
  }, []);

  // Call from inside a tap/click: unlocks audio on iOS and starts the music.
  const unlock = useCallback(() => {
    enabledRef.current = true;
    const ctx = ensureContext();
    startSilentLoop();
    if (!ctx) return;
    resumeContext(ctx);
    startMusic();
  }, [ensureContext, startMusic, startSilentLoop]);

  const stopAll = useCallback(() => {
    enabledRef.current = false;
    stopMusic();
    silentRef.current?.pause();
  }, [stopMusic]);

  // Unlock inside the first tap anywhere (an iOS requirement), and re-unlock
  // after the app comes back from the background.
  useEffect(() => {
    const onGesture = () => {
      if (enabledRef.current) unlock();
    };
    const onVisible = () => {
      if (document.hidden || !enabledRef.current) return;
      const ctx = ctxRef.current;
      if (ctx && ctx.state !== "running") resumeContext(ctx);
      startSilentLoop();
    };
    window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
    window.addEventListener("touchend", onGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onGesture, true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("touchend", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [unlock, startSilentLoop]);

  useEffect(() => {
    if (!enabled) {
      stopMusic();
      silentRef.current?.pause();
    }
  }, [enabled, stopMusic]);

  const tone = useCallback(
    (from: number, to: number, dur: number, delay = 0, type: OscillatorType = "sine", vol = 0.22) => {
      if (!enabledRef.current) return;
      const ctx = ensureContext();
      if (!ctx || !masterRef.current) return;
      startSilentLoop();
      resumeContext(ctx);
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = ctx.currentTime + delay + 0.01;
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain).connect(masterRef.current);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      } catch {
        /* sound is a treat, never a blocker */
      }
    },
    [ensureContext, startSilentLoop],
  );

  return {
    unlock,
    stopAll,
    pop: () => tone(520, 140, 0.16),
    squelch: () => {
      tone(220, 90, 0.22, 0, "triangle");
      tone(330, 120, 0.2, 0.14, "triangle");
      tone(260, 80, 0.26, 0.3, "triangle");
    },
    plop: () => tone(300, 70, 0.24),
    boing: () => tone(180, 620, 0.32),
    blow: () => tone(280, 720, 0.85, 0, "sine", 0.055),
    bubblePop: () => tone(900, 180, 0.12),
    sprinkle: () => {
      tone(1900 + Math.random() * 1100, 2600, 0.09, 0, "sine", 0.045);
      tone(2300 + Math.random() * 900, 3000, 0.08, 0.05, "sine", 0.035);
    },
    pour: () => {
      tone(150 + Math.random() * 60, 85, 0.2, 0, "triangle", 0.07);
      tone(240 + Math.random() * 80, 130, 0.16, 0.07, "sine", 0.04);
    },
    drop: () => tone(760, 320, 0.11, 0, "sine", 0.09),
    chime: () => {
      tone(659, 659, 0.22, 0);
      tone(784, 784, 0.22, 0.13);
      tone(1047, 1047, 0.36, 0.26);
    },
  };
}

/* ------------------------------ app ------------------------------ */

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("make");
  const [soundOn, setSoundOn] = useState(true);
  const sounds = useSounds(soundOn);

  // Making slime from raw ingredients, one hands-on step at a time:
  // glue -> water -> color drops -> stir -> sprinkle magic -> activator ->
  // stir/knead -> finished slime that can be bottled.
  type Phase = "glue" | "water" | "color" | "stir" | "magic" | "activator" | "knead" | "done";
  const PHASES: { id: Phase; label: string }[] = [
    { id: "glue", label: "Glue" },
    { id: "water", label: "Water" },
    { id: "color", label: "Color" },
    { id: "stir", label: "Stir" },
    { id: "magic", label: "Magic" },
    { id: "activator", label: "Activator" },
    { id: "knead", label: "Knead" },
    { id: "done", label: "Slime!" },
  ];
  const [phase, setPhase] = useState<Phase>("glue");
  const [glueAmt, setGlueAmt] = useState(0);
  const [waterAmt, setWaterAmt] = useState(0);
  const [colorAmt, setColorAmt] = useState(0);
  const [stirAmt, setStirAmt] = useState(0);
  const [stirAngle, setStirAngle] = useState(0);
  const [activatorAmt, setActivatorAmt] = useState(0);
  const [kneadAmt, setKneadAmt] = useState(0);
  const [color, setColor] = useState(COLORS[0]?.hex ?? "#ff5da2");
  const [swirl, setSwirl] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<"main" | "swirl">("main");
  const [type, setType] = useState<SlimeType>("jelly");
  const [mixIns, setMixIns] = useState<MixIn[]>([]);
  const [landed, setLanded] = useState<Landed[]>([]);
  const [message, setMessage] = useState("First, pour the glue!");

  // The bottle / spoon the child drags over the bowl (SVG coordinates).
  const [toolPos, setToolPos] = useState({ x: 200, y: 92 });
  const [tilt, setTilt] = useState(-20);
  const [toolDown, setToolDown] = useState(false);
  const [pouring, setPouring] = useState(false);
  const [burst, setBurst] = useState(false);
  const [spoonPos, setSpoonPos] = useState({ x: 272, y: 216 });
  const [spoonAngle, setSpoonAngle] = useState(24);
  const [sprinkle, setSprinkle] = useState<{ id: string; name: string } | null>(null);
  const [sprinkleAmt, setSprinkleAmt] = useState(0);
  const [falling, setFalling] = useState<
    { key: number; id: string; x: number; y: number; fall: number; sway: number; rot: number; i: number; dur: number; tint: string }[]
  >([]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const toolPosRef = useRef(toolPos);
  const tiltRef = useRef(tilt);
  const phaseRef = useRef(phase);
  const sprinkleRef = useRef(sprinkle);
  const sprinkleAmtRef = useRef(0);
  const landedRef = useRef<Landed[]>([]);
  const lastAngleRef = useRef<number | null>(null);
  const lastToolRef = useRef<{ x: number; y: number } | null>(null);
  const downAtRef = useRef(0);
  const lastSoundRef = useRef(0);
  const fallKeyRef = useRef(0);
  toolPosRef.current = toolPos;
  tiltRef.current = tilt;
  phaseRef.current = phase;
  sprinkleRef.current = sprinkle;
  landedRef.current = landed;

  // Bottling
  const [bottling, setBottling] = useState(false);
  const [bottleColor, setBottleColor] = useState(BOTTLE_COLORS[1]?.hex ?? "#9b5de5");
  const [bottleShape, setBottleShape] = useState<BottleShape>("jar");
  const [slimeName, setSlimeName] = useState("");
  const [saveError, setSaveError] = useState("");
  const [confetti, setConfetti] = useState(0);
  const [justSavedId, setJustSavedId] = useState<number | null>(null);

  // Playing
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [playAnim, setPlayAnim] = useState<{ kind: PlayAnim; nonce: number } | null>(null);
  const [pokes, setPokes] = useState(0);
  const [floaters, setFloaters] = useState<{ id: number; x: number; c: string }[]>([]);
  const [confirmToss, setConfirmToss] = useState(false);

  const slimesQuery = useQuery({
    queryKey: ["slimes"],
    queryFn: () => api.listSlimes({}),
  });
  const slimes = slimesQuery.data?.slimes ?? [];
  const playing = slimes.find((s) => s.id === playingId) ?? null;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["slimes"] });

  const resetRecipe = () => {
    setPhase("glue");
    setGlueAmt(0);
    setWaterAmt(0);
    setColorAmt(0);
    setStirAmt(0);
    setStirAngle(0);
    setActivatorAmt(0);
    setKneadAmt(0);
    setMixIns([]);
    setLanded([]);
    setSwirl(null);
    setColorMode("main");
    setSprinkle(null);
    sprinkleAmtRef.current = 0;
    setSprinkleAmt(0);
    setFalling([]);
    setPouring(false);
    setToolDown(false);
    setToolPos({ x: 200, y: 92 });
    setTilt(-20);
  };

  const save = useMutation({
    mutationFn: () =>
      api.saveSlime({
        name: slimeName.trim(),
        color,
        swirlColor: swirl,
        slimeType: type,
        ingredients: mixIns.filter((m) => m.scoops > 0),
        bottleColor,
        bottleShape,
      }),
    onSuccess: ({ id }) => {
      setBottling(false);
      setJustSavedId(id);
      setConfetti((c) => c + 1);
      sounds.chime();
      resetRecipe();
      setView("shelf");
      setMessage("Your slime is safe in its bottle!");
      void invalidate();
    },
    onError: (e) => setSaveError(e instanceof Error ? e.message : "The bottle slipped! Try again."),
  });

  const toss = useMutation({
    mutationFn: (id: number) => api.deleteSlime({ id }),
    onSuccess: () => {
      setConfirmToss(false);
      setPlayingId(null);
      setView("shelf");
      void invalidate();
    },
    onError: () => setConfirmToss(false),
  });

  useEffect(() => {
    if (!confetti) return;
    const t = setTimeout(() => setConfetti(0), 2800);
    return () => clearTimeout(t);
  }, [confetti]);

  const kind = useMemo(() => kindLabel(color, type, mixIns), [color, type, mixIns]);
  const phaseIndex = PHASES.findIndex((p) => p.id === phase);
  const phaseAmt =
    phase === "glue" ? glueAmt
    : phase === "water" ? waterAmt
    : phase === "color" ? colorAmt
    : phase === "stir" ? stirAmt
    : phase === "activator" ? activatorAmt
    : phase === "knead" ? kneadAmt
    : phase === "done" ? 1
    : sprinkle ? sprinkleAmt / 3 : 0;
  const pourKind: PourKind | null =
    phase === "glue" ? "glue"
    : phase === "water" ? "water"
    : phase === "color" ? "color"
    : phase === "activator" ? "activator"
    : null;
  const dropTint = colorMode === "swirl" && swirl ? swirl : color;
  const displayTilt = tilt + (pouring || burst ? -13 : 0);

  const baseTilt = (p: Phase) =>
    p === "water" ? -30 : p === "color" ? -14 : p === "magic" ? -28 : -20;

  const advance = useCallback(
    (from: Phase, to: Phase, msg: string) => {
      if (phaseRef.current !== from) return;
      setPhase(to);
      setMessage(msg);
      setPouring(false);
      setBurst(false);
      setToolDown(false);
      setSprinkle(null);
      setToolPos({ x: 200, y: to === "magic" ? 112 : 92 });
      setTilt(baseTilt(to));
      setSpoonPos({ x: 272, y: 216 });
      setSpoonAngle(24);
      if (to === "done") {
        // Kneading mixes the sprinkled magic all through the slime.
        setLanded((prev) =>
          prev.map((p, i) => {
            const spot = SPOTS[(i * 29 + 11) % SPOTS.length] ?? { x: 200, y: 180, r: 0 };
            return { ...p, x: spot.x, y: spot.y };
          }),
        );
        setConfetti((c) => c + 1);
        sounds.chime();
      } else {
        sounds.pop();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // A finished pour / stir moves on to the next ingredient by itself.
  useEffect(() => {
    const steps: Partial<Record<Phase, { amt: number; to: Phase; msg: string }>> = {
      glue: { amt: glueAmt, to: "water", msg: "Glue in! Now add some water." },
      water: { amt: waterAmt, to: "color", msg: "Now squeeze in some color!" },
      stir: { amt: stirAmt, to: "magic", msg: "All mixed! Sprinkle in some magic." },
      activator: { amt: activatorAmt, to: "knead", msg: "It's turning into slime! Stir and knead!" },
      knead: { amt: kneadAmt, to: "done", msg: "You made slime!" },
    };
    const step = steps[phase];
    if (!step || step.amt < 1) return;
    const from = phase;
    const t = setTimeout(() => advance(from, step.to, step.msg), 750);
    return () => clearTimeout(t);
  }, [phase, glueAmt, waterAmt, stirAmt, activatorAmt, kneadAmt, advance]);

  const throttledSound = (fn: () => void, ms = 240) => {
    const now = Date.now();
    if (now - lastSoundRef.current < ms) return;
    lastSoundRef.current = now;
    fn();
  };

  const nozzlePos = (kind: PourKind) => {
    const o = POUR_NOZZLE[kind];
    const rad = (displayTilt * Math.PI) / 180;
    return {
      x: toolPos.x + o.x * Math.cos(rad) - o.y * Math.sin(rad),
      y: toolPos.y + o.x * Math.sin(rad) + o.y * Math.cos(rad),
    };
  };

  const spawnDrop = () => {
    const n = nozzlePos("color");
    const key = ++fallKeyRef.current;
    const fall = Math.max(30, 240 - n.y);
    setFalling((f) => [
      ...f.slice(-40),
      { key, id: "__drop", x: n.x, y: n.y, fall, sway: 0, rot: 0, i: key, dur: 420, tint: dropTint },
    ]);
    setTimeout(() => setFalling((f) => f.filter((p) => p.key !== key)), 460);
    setColorAmt((a) => Math.min(1, a + 0.1));
    sounds.drop();
    if (colorMode === "swirl" && !swirl) setSwirl(color);
  };
  const spawnDropRef = useRef(spawnDrop);
  spawnDropRef.current = spawnDrop;

  // Holding the bottle down (or a Pour-button burst) pours.
  useEffect(() => {
    if ((!pouring && !burst) || !pourKind) return;
    const kindNow = pourKind;
    const iv = setInterval(
      () => {
        if (kindNow === "color") {
          spawnDropRef.current();
          return;
        }
        const d = burst ? 0.036 : 0.02;
        if (kindNow === "glue") setGlueAmt((a) => Math.min(1, a + d));
        else if (kindNow === "water") setWaterAmt((a) => Math.min(1, a + d));
        else setActivatorAmt((a) => Math.min(1, a + d));
        throttledSound(() => sounds.pour(), 300);
      },
      kindNow === "color" ? 190 : 55,
    );
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pouring, burst, pourKind]);

  const burstTimerRef = useRef<number | null>(null);
  const pourBurst = () => {
    setBurst(true);
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setBurst(false), 680);
  };

  const pickColor = (hex: string, name: string) => {
    sounds.pop();
    if (colorMode === "main") {
      setColor(hex);
      setMessage(`${name}! Drag the dropper and squeeze!`);
    } else {
      setSwirl(hex === swirl ? null : hex);
      setMessage(hex === swirl ? "Swirl taken out." : `${name} swirl — squeeze some in!`);
    }
  };

  /* ---- sprinkling magic from the shaker bottle ---- */

  const setSprinkleAmount = (amt: number) => {
    const clamped = Math.min(3, Math.max(0, amt));
    sprinkleAmtRef.current = clamped;
    setSprinkleAmt(clamped);
    const id = sprinkleRef.current?.id;
    if (!id) return;
    const scoops = clamped <= 0.04 ? 0 : Math.min(3, Math.max(1, Math.round(clamped)));
    setMixIns((prev) => {
      const found = prev.find((m) => m.id === id);
      if ((found?.scoops ?? 0) === scoops) return prev;
      if (scoops === 0) return prev.filter((m) => m.id !== id);
      if (!found) return [...prev, { id, scoops }];
      return prev.map((m) => (m.id === id ? { ...m, scoops } : m));
    });
  };

  const spawnSprinkle = (count: number) => {
    const ing = sprinkleRef.current;
    if (!ing) return;
    const rad = (tiltRef.current * Math.PI) / 180;
    const mouth = {
      x: toolPosRef.current.x - 44 * Math.sin(rad),
      y: toolPosRef.current.y + 44 * Math.cos(rad),
    };
    const batch: typeof falling = [];
    for (let s = 0; s < count; s++) {
      const key = ++fallKeyRef.current;
      const landX = mouth.x + (Math.random() - 0.5) * 64;
      const landY = 226 + Math.random() * 34;
      const onSlime =
        Math.pow((landX - 200) / 150, 2) + Math.pow((landY - 243) / 34, 2) < 1.15;
      const dur = 480 + Math.random() * 220;
      batch.push({
        key,
        id: ing.id,
        x: mouth.x + (Math.random() - 0.5) * 26,
        y: mouth.y,
        fall: Math.max(24, (onSlime ? landY : 292) - mouth.y),
        sway: landX - mouth.x,
        rot: Math.random() * 360,
        i: key,
        dur,
        tint: "",
      });
      if (onSlime) {
        const piece: Landed = {
          id: ing.id,
          x: landX,
          y: landY,
          rot: Math.random() * 360,
          scale: 0.5 + Math.random() * 0.35,
          i: key,
        };
        setTimeout(() => {
          setLanded((prev) => {
            const mine = prev.filter((p) => p.id === ing.id).length;
            if (mine >= 110 || prev.length >= 260) return prev;
            return [...prev, piece];
          });
        }, dur);
      }
      setTimeout(() => setFalling((f) => f.filter((p) => p.key !== key)), dur + 60);
    }
    setFalling((f) => [...f.slice(-70), ...batch]);
    setSprinkleAmount(sprinkleAmtRef.current + count * 0.0055);
    throttledSound(() => sounds.sprinkle(), 150);
  };
  const spawnSprinkleRef = useRef(spawnSprinkle);
  spawnSprinkleRef.current = spawnSprinkle;

  // Holding the shaker down keeps sprinkling where it is.
  useEffect(() => {
    if (!sprinkle || !toolDown) return;
    const iv = setInterval(() => spawnSprinkleRef.current(4), 48);
    return () => clearInterval(iv);
  }, [sprinkle, toolDown]);

  const openSprinkle = (id: string, name: string) => {
    if (sprinkle?.id === id) {
      doneSprinkle();
      return;
    }
    sounds.pop();
    setSprinkle({ id, name });
    sprinkleRef.current = { id, name };
    const scoops = mixIns.find((m) => m.id === id)?.scoops ?? 0;
    sprinkleAmtRef.current = scoops;
    setSprinkleAmt(scoops);
    setToolPos({ x: 200, y: 112 });
    setTilt(-28);
    setMessage(`Drag the bottle to sprinkle ${name.toLowerCase()}!`);
  };

  const doneSprinkle = () => {
    if (!sprinkle) return;
    const scoops = mixIns.find((m) => m.id === sprinkle.id)?.scoops ?? 0;
    sounds.pop();
    setMessage(
      scoops > 0
        ? `${sprinkle.name} in! Pick more magic or add activator.`
        : "Pick a magic jar to sprinkle!",
    );
    setSprinkle(null);
    sprinkleRef.current = null;
  };

  const emptySprinkle = () => {
    if (!sprinkle) return;
    setLanded((prev) => prev.filter((p) => p.id !== sprinkle.id));
    setSprinkleAmount(0);
    sounds.plop();
    setMessage(`${sprinkle.name} taken back out.`);
  };

  const shakeBurst = () => {
    if (!sprinkle || burst) return;
    setBurst(true);
    spawnSprinkle(16);
    setTimeout(() => spawnSprinkleRef.current(12), 180);
    setTimeout(() => setBurst(false), 520);
  };

  /* ---- dragging tools over the bowl ---- */

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 200, y: 120 };
    const scale = Math.min(rect.width / 400, rect.height / 380);
    const ox = (rect.width - 400 * scale) / 2;
    const oy = (rect.height - 380 * scale) / 2;
    return {
      x: (e.clientX - rect.left - ox) / scale,
      y: (e.clientY - rect.top - oy) / scale,
    };
  };

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  const moveTool = (pos: { x: number; y: number }) => {
    const next = {
      x: clamp(pos.x, 72, 328),
      y: clamp(pos.y, phaseRef.current === "magic" ? 76 : 54, phaseRef.current === "magic" ? 184 : 172),
    };
    const last = lastToolRef.current;
    if (last) {
      const dx = next.x - last.x;
      const base = baseTilt(phaseRef.current);
      setTilt((t) => clamp(t + dx * 0.28, base - 18, base + 18));
    }
    lastToolRef.current = next;
    setToolPos(next);
  };

  const stirBy = (deltaRad: number) => {
    const turns = Math.abs(deltaRad) / (Math.PI * 2);
    if (phaseRef.current === "stir") {
      setStirAmt((a) => Math.min(1, a + turns / 2));
      setStirAngle((a) => a + (deltaRad * 180) / Math.PI);
    } else if (phaseRef.current === "knead") {
      setKneadAmt((a) => Math.min(1, a + turns / 1.6));
    }
    throttledSound(() => sounds.squelch(), 420);
  };

  const stirBurst = () => {
    if (burst) return;
    setBurst(true);
    sounds.squelch();
    stirBy(Math.PI * 1.4);
    setSpoonAngle((a) => a + 140);
    setTimeout(() => setBurst(false), 520);
  };

  const onToolDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pos = toSvg(e);
    downAtRef.current = Date.now();
    lastToolRef.current = null;
    setToolDown(true);
    if (pourKind) {
      moveTool(pos);
      setPouring(true);
      if (pourKind === "color") spawnDropRef.current();
    } else if (phase === "stir" || phase === "knead") {
      setSpoonPos({ x: clamp(pos.x, 56, 344), y: clamp(pos.y, 96, 302) });
      lastAngleRef.current = Math.atan2(pos.y - 228, pos.x - 200);
    } else if (phase === "magic" && sprinkle) {
      moveTool(pos);
      spawnSprinkle(3);
    }
  };

  const onToolMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!toolDown) return;
    const pos = toSvg(e);
    if (pourKind || (phase === "magic" && sprinkle)) {
      moveTool(pos);
    } else if (phase === "stir" || phase === "knead") {
      setSpoonPos({ x: clamp(pos.x, 56, 344), y: clamp(pos.y, 96, 302) });
      const angle = Math.atan2(pos.y - 228, pos.x - 200);
      const radius = Math.hypot(pos.x - 200, pos.y - 228);
      if (lastAngleRef.current !== null && radius > 34) {
        let delta = angle - lastAngleRef.current;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        stirBy(delta);
        setSpoonAngle((angle * 180) / Math.PI + 90);
      }
      lastAngleRef.current = angle;
    }
  };

  const onToolUp = () => {
    const wasTap = Date.now() - downAtRef.current < 260;
    setToolDown(false);
    setPouring(false);
    lastAngleRef.current = null;
    lastToolRef.current = null;
    setTilt(baseTilt(phaseRef.current));
    if (wasTap && phaseRef.current === "magic" && sprinkleRef.current) shakeBurst();
  };

  const openBottling = () => {
    setSlimeName(kind);
    setSaveError("");
    setBottling(true);
  };

  const startOver = () => {
    resetRecipe();
    sounds.pop();
    setMessage("Fresh bowl! First, pour the glue!");
  };

  const play = (anim: PlayAnim) => {
    setPlayAnim({ kind: anim, nonce: Date.now() });
    if (anim === "poke") {
      sounds.pop();
      setPokes((p) => p + 1);
    } else if (anim === "bounce") sounds.boing();
    else if (anim === "bubble") sounds.blow();
    else sounds.squelch();
  };

  const spawnHearts = () => {
    const id = Date.now() + Math.random();
    setFloaters((f) => [
      ...f.slice(-7),
      { id, x: 32 + Math.random() * 36, c: RAINBOW[Math.floor(Math.random() * RAINBOW.length)] ?? "#ff5da2" },
    ]);
    setTimeout(() => setFloaters((f) => f.filter((h) => h.id !== id)), 950);
  };

  const takeOut = (slime: Slime) => {
    // Just opens the one bottled slime on the play mat — nothing is copied
    // or saved. The play slime plops down onto the mat by itself.
    setPlayingId(slime.id);
    setPokes(0);
    setConfirmToss(false);
    setPlayAnim(null);
    setFloaters([]);
    sounds.plop();
    setView("play");
  };

  return (
    <div className="dot-bg min-h-dvh text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      {confetti > 0 && (
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 60 }).map((_, i) => (
            <span
              key={`${confetti}-${i}`}
              className="anim-confetti absolute top-0 block"
              style={{
                left: `${(i * 37) % 100}%`,
                width: 8 + (i % 4) * 3,
                height: 12 + (i % 3) * 5,
                borderRadius: i % 3 === 0 ? "50%" : 3,
                background: RAINBOW[i % RAINBOW.length],
                animationDelay: `${(i % 12) * 0.09}s`,
              }}
            />
          ))}
        </div>
      )}

      <main
        className={`mx-auto w-full max-w-6xl px-3 sm:px-5 ${
          view === "make"
            ? "flex h-dvh flex-col overflow-hidden pb-2 md:block md:h-auto md:min-h-dvh md:overflow-visible md:pb-safe"
            : "pb-safe"
        }`}
      >
        {/* tabs */}
        <div className="flex shrink-0 items-center gap-2 pt-2 sm:gap-3 md:pt-3">
          <button
            type="button"
            aria-pressed={view === "make"}
            onClick={() => setView("make")}
            className={`flex-1 rounded-full px-3 py-2.5 text-base font-black shadow-sm transition sm:flex-none sm:px-7 md:py-3 md:text-xl ${
              view === "make"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            Make Slime
          </button>
          <button
            type="button"
            aria-pressed={view === "shelf" || view === "play"}
            onClick={() => setView("shelf")}
            className={`flex-1 rounded-full px-3 py-2.5 text-base font-black shadow-sm transition sm:flex-none sm:px-7 md:py-3 md:text-xl ${
              view === "shelf" || view === "play"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            My Bottles{slimes.length > 0 ? ` (${slimes.length})` : ""}
          </button>
          <button
            type="button"
            aria-label={soundOn ? "Turn music and sounds off" : "Turn music and sounds on"}
            aria-pressed={soundOn}
            onClick={() => {
              if (soundOn) {
                setSoundOn(false);
                sounds.stopAll();
              } else {
                setSoundOn(true);
                // Unlock + confirm inside this tap so iPad actually plays it.
                sounds.unlock();
                sounds.pop();
              }
            }}
            className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-xl font-black shadow-sm md:h-12 md:w-12"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l6 5V4L8 9H4z" fill="currentColor" stroke="none" />
              {soundOn ? (
                <path d="M17 9c1.2 1.6 1.2 4.4 0 6M19.5 6.5c2.4 3.2 2.4 7.8 0 11" />
              ) : (
                <path d="M17 9l5 6M22 9l-5 6" />
              )}
            </svg>
          </button>
        </div>

        {view === "make" && (
          <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2 md:mt-3 md:grid md:flex-none md:grid-cols-[1.05fr_0.95fr] md:gap-3 md:pb-6 lg:gap-5">
            {/* stage */}
            <section className="relative shrink-0 overflow-hidden rounded-[1.5rem] bg-[var(--surface)] p-2 shadow-sm sm:p-4 md:sticky md:top-3 md:self-start md:rounded-[2rem]">
              <div className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full bg-[#ffe0ef] opacity-70" aria-hidden="true" />
              <div className="pointer-events-none absolute -bottom-12 -right-8 h-40 w-40 rounded-full bg-[#d9f4ff] opacity-70" aria-hidden="true" />
              <div
                ref={stageRef}
                className="relative mx-auto h-[31dvh] min-h-[212px] w-full max-w-[520px] md:aspect-[400/380] md:h-auto"
              >
                {phase === "done" || phase === "knead" ? (
                  <SlimeBlob
                    color={color}
                    swirl={swirl}
                    type={type}
                    mixIns={mixIns}
                    inBowl
                    mixing={phase === "knead" && toolDown}
                    landed={landed}
                    formation={phase === "done" ? 1 : 0.3 + kneadAmt * 0.7}
                  />
                ) : (
                  <LiquidBowl
                    glueAmt={glueAmt}
                    waterAmt={waterAmt}
                    color={color}
                    colorAmt={colorAmt}
                    swirl={swirl}
                    type={type}
                    stirAmt={stirAmt}
                    stirAngle={stirAngle}
                    activatorAmt={activatorAmt}
                    landed={landed}
                  />
                )}

                {phase === "done" && (
                  <button
                    type="button"
                    aria-label="Poke the slime in the bowl"
                    className="absolute inset-0 h-full w-full cursor-pointer"
                    onClick={() => {
                      sounds.pop();
                      setMessage("Boop! It jiggles!");
                    }}
                  />
                )}

                {(pourKind || phase === "stir" || phase === "knead" || (phase === "magic" && sprinkle)) && (
                  <div
                    role="application"
                    aria-label={
                      pourKind
                        ? phase === "color"
                          ? "Drag the color dropper over the bowl and hold to squeeze drops in"
                          : `Drag the ${phase} bottle over the bowl and hold to pour`
                        : phase === "magic"
                          ? `Drag the ${sprinkle?.name ?? "magic"} shaker bottle over the bowl to sprinkle`
                          : "Drag the spoon around in circles to stir"
                    }
                    className="absolute inset-0 touch-none select-none cursor-grab active:cursor-grabbing"
                    onPointerDown={onToolDown}
                    onPointerMove={onToolMove}
                    onPointerUp={onToolUp}
                    onPointerCancel={onToolUp}
                  >
                    <svg viewBox="0 0 400 380" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                      {(pouring || burst) && pourKind && pourKind !== "color" && (() => {
                        const n = nozzlePos(pourKind);
                        const sy = phase === "glue" ? 250 : phase === "water" ? 246 : 242;
                        const sx = Math.min(316, Math.max(84, n.x));
                        const stream =
                          pourKind === "glue" ? "#ffffff" : pourKind === "water" ? "#7fd4f7" : "#c9a7f5";
                        return (
                          <g>
                            <path
                              d={`M${n.x - 5},${n.y} C${n.x - 4},${(n.y + sy) / 2} ${sx - 8},${sy - 26} ${sx - 9},${sy} L${sx + 9},${sy} C${sx + 8},${sy - 26} ${n.x + 4},${(n.y + sy) / 2} ${n.x + 5},${n.y} Z`}
                              fill={stream}
                              opacity={pourKind === "glue" ? 0.95 : 0.75}
                            />
                            <path d={`M${n.x},${n.y + 4} C${n.x},${(n.y + sy) / 2} ${sx},${sy - 20} ${sx},${sy}`}
                              fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
                            <ellipse className="anim-ripple" cx={sx} cy={sy + 4} rx="26" ry="8"
                              fill="none" stroke={stream} strokeWidth="4" />
                          </g>
                        );
                      })()}
                      {falling.map((p) => (
                        <g key={p.key} transform={`translate(${p.x} ${p.y})`}>
                          <g
                            className="anim-sprinkle-fall"
                            style={
                              {
                                "--fall": `${p.fall}px`,
                                "--sway": `${p.sway}px`,
                                animationDuration: `${p.dur}ms`,
                              } as CSSProperties
                            }
                          >
                            {p.id === "__drop" ? (
                              <path d="M0,-9 C5,-1 7,3 7,7 A7,7 0 1 1 -7,7 C-7,3 -5,-1 0,-9 Z" fill={p.tint} />
                            ) : (
                              <g transform={`rotate(${p.rot}) scale(0.62)`}>
                                <Particle id={p.id} x={0} y={0} i={p.i} rot={0} />
                              </g>
                            )}
                          </g>
                        </g>
                      ))}
                      {pourKind && (
                        <g className={!toolDown && !burst ? "anim-bob" : undefined}>
                          <PourBottle
                            kind={pourKind}
                            tint={dropTint}
                            x={toolPos.x}
                            y={toolPos.y}
                            tilt={displayTilt}
                            shaking={burst}
                          />
                        </g>
                      )}
                      {phase === "magic" && sprinkle && (
                        <g className={!toolDown && !burst ? "anim-bob" : undefined}>
                          <ShakerBottle
                            ingredientId={sprinkle.id}
                            x={toolPos.x}
                            y={toolPos.y}
                            tilt={tilt}
                            shaking={burst || toolDown}
                          />
                        </g>
                      )}
                      {(phase === "stir" || phase === "knead") && (
                        <g className={!toolDown && !burst ? "anim-bob" : undefined}>
                          <Spoon x={spoonPos.x} y={spoonPos.y} angle={spoonAngle} />
                        </g>
                      )}
                    </svg>
                  </div>
                )}
              </div>

              <p role="status" className="relative min-h-6 truncate text-center text-base font-extrabold md:min-h-8 md:text-xl">
                {message}
              </p>
              <p className="relative truncate text-center text-sm font-bold text-[var(--dim)] md:text-base">
                {phase === "done" ? (
                  <>
                    You made: <span className="text-[var(--text)]">{kind}</span>
                  </>
                ) : (
                  <>
                    Step {phaseIndex + 1} of {PHASES.length} · {PHASES[phaseIndex]?.label}
                    {sprinkle
                      ? ` · ${sprinkle.name}: ${Math.min(3, Math.max(sprinkleAmt > 0.04 ? 1 : 0, Math.round(sprinkleAmt)))} scoop${sprinkleAmt >= 1.5 ? "s" : ""}`
                      : ""}
                  </>
                )}
              </p>
              {phase !== "done" && (
                <div className="relative mx-auto mt-1.5 h-3 w-full max-w-[420px] overflow-hidden rounded-full bg-[var(--space-surface-alt)]" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                    style={{ width: `${Math.round(phaseAmt * 100)}%` }}
                  />
                </div>
              )}

              {sprinkle && phase === "magic" && (
                <div className="relative mt-2 flex justify-center gap-2 md:mt-3 sm:gap-3">
                  <button
                    type="button"
                    onClick={shakeBurst}
                    className="flex-1 whitespace-nowrap rounded-full bg-[#ffd93d] px-3 py-2.5 text-base font-black text-[#6b4e00] shadow-md transition active:scale-95 md:flex-none md:px-7 md:py-3 md:text-lg"
                  >
                    Shake It!
                  </button>
                  <button
                    type="button"
                    onClick={doneSprinkle}
                    className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-2.5 text-base font-black text-[var(--on-accent)] shadow-md transition active:scale-95 md:flex-none md:px-8 md:py-3 md:text-lg"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={emptySprinkle}
                    className="whitespace-nowrap rounded-full bg-[var(--space-surface-alt)] px-3 py-2.5 text-sm font-black text-[var(--dim)] transition active:scale-95 md:px-5 md:py-3"
                  >
                    Take it out
                  </button>
                </div>
              )}
              {phase === "done" && (
                <div className="relative mt-2 flex justify-center gap-2 md:mt-3 sm:gap-3">
                  <button
                    type="button"
                    onClick={openBottling}
                    className="flex-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-2.5 text-base font-black text-[var(--on-accent)] shadow-md transition active:scale-95 md:flex-none md:px-8 md:py-3.5 md:text-xl"
                  >
                    Bottle It!
                  </button>
                  <button
                    type="button"
                    onClick={startOver}
                    className="flex-1 whitespace-nowrap rounded-full bg-[#ffd93d] px-3 py-2.5 text-base font-black text-[#6b4e00] shadow-md transition active:scale-95 md:flex-none md:px-6 md:py-3.5 md:text-lg"
                  >
                    Make Another
                  </button>
                </div>
              )}
            </section>

            {/* step controls */}
            <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pb-safe md:flex-none md:gap-3 md:overflow-visible">
              <div className="shrink-0 rounded-[1.5rem] bg-[var(--surface)] p-3 shadow-sm md:rounded-[2rem] md:p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {PHASES.map((p, i) => (
                      <span
                        key={p.id}
                        className={`h-2.5 rounded-full transition-all ${
                          i === phaseIndex
                            ? "w-7 bg-[var(--accent)]"
                            : i < phaseIndex
                              ? "w-2.5 bg-[#2ee6a8]"
                              : "w-2.5 bg-[var(--border)]"
                        }`}
                      />
                    ))}
                  </div>
                  {(phase !== "glue" || glueAmt > 0) && (
                    <button
                      type="button"
                      onClick={startOver}
                      className="rounded-full bg-[var(--space-surface-alt)] px-4 py-1.5 text-sm font-black text-[var(--dim)]"
                    >
                      Start over
                    </button>
                  )}
                </div>

                {phase === "glue" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">1. Pour the glue!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      Every slime starts with glue. Drag the glue bottle over the bowl and hold it down to pour!
                    </p>
                    <button
                      type="button"
                      onClick={pourBurst}
                      className="mt-3 w-full rounded-full bg-[#ff8c42] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95"
                    >
                      Pour the Glue!
                    </button>
                  </div>
                )}

                {phase === "water" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">2. Add water</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      A splash of water makes the glue stretchy. Drag the jug over the bowl and hold to pour!
                    </p>
                    <button
                      type="button"
                      onClick={pourBurst}
                      className="mt-3 w-full rounded-full bg-[#4361ee] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95"
                    >
                      Pour the Water!
                    </button>
                  </div>
                )}

                {phase === "color" && (
                  <div className="mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xl font-black">3. Squeeze in color!</h2>
                      <div className="flex rounded-full bg-[var(--space-surface-alt)] p-1" role="group" aria-label="Color mode">
                        {(["main", "swirl"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            aria-pressed={colorMode === m}
                            onClick={() => setColorMode(m)}
                            className={`rounded-full px-4 py-1.5 text-sm font-black capitalize ${
                              colorMode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)]"
                            }`}
                          >
                            {m === "main" ? "Slime" : "Swirl"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-6 gap-2">
                      {COLORS.map((c) => {
                        const selected = colorMode === "main" ? color === c.hex : swirl === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            aria-label={`${c.name}${colorMode === "swirl" ? " swirl" : ""} color`}
                            aria-pressed={selected}
                            onClick={() => pickColor(c.hex, c.name)}
                            className={`aspect-square w-full rounded-full shadow-inner transition active:scale-90 ${
                              selected ? "ring-4 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]" : ""
                            }`}
                            style={{
                              background: `radial-gradient(circle at 32% 28%, ${shade(c.hex, 0.55)}, ${c.hex} 62%, ${shade(c.hex, -0.18)})`,
                            }}
                          />
                        );
                      })}
                    </div>
                    <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                      {colorName(color)}
                      {swirl ? ` with a ${colorName(swirl)} swirl` : " — tap Swirl to add a second color"}
                      . Drag the dropper over the bowl and hold to squeeze drops in!
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={pourBurst}
                        className="flex-1 rounded-full bg-[#9b5de5] px-4 py-3 text-base font-black text-white shadow-md transition active:scale-95"
                      >
                        Squeeze Drops!
                      </button>
                      <button
                        type="button"
                        disabled={colorAmt < 0.45}
                        onClick={() => advance("color", "stir", "Stir the color in! Drag the spoon in circles!")}
                        className="flex-1 rounded-full bg-[var(--accent)] px-4 py-3 text-base font-black text-[var(--on-accent)] shadow-md transition active:scale-95 disabled:opacity-40"
                      >
                        Stir It! →
                      </button>
                    </div>
                    {colorAmt < 0.45 && (
                      <p className="mt-2 text-center text-sm font-bold text-[var(--dim)]">
                        Squeeze in a few more drops first!
                      </p>
                    )}
                    <h3 className="mt-3 font-black">Slime kind</h3>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {SLIME_TYPES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={type === t.id}
                          aria-label={`${t.name} slime, ${t.blurb}`}
                          onClick={() => {
                            setType(t.id);
                            sounds.pop();
                            setMessage(`${t.name} slime — ${t.blurb}!`);
                          }}
                          className={`rounded-3xl px-1 py-2.5 text-center transition active:scale-95 ${
                            type === t.id
                              ? "bg-[var(--accent)] text-[var(--on-accent)]"
                              : "bg-[var(--space-surface-alt)] text-[var(--text)]"
                          }`}
                        >
                          <span className="block text-base font-black leading-tight">{t.name}</span>
                          <span className={`block text-[11px] font-bold leading-tight ${type === t.id ? "" : "text-[var(--dim)]"}`}>
                            {t.blurb}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {phase === "stir" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">4. Stir, stir, stir!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      Drag the spoon around in big circles to mix the glue, water, and color together.
                    </p>
                    <button
                      type="button"
                      onClick={stirBurst}
                      className="mt-3 w-full rounded-full bg-[#9b5de5] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95"
                    >
                      Stir!
                    </button>
                  </div>
                )}

                {phase === "magic" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">5. Sprinkle in magic!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      Tap a jar to pick up its shaker bottle, then drag the bottle over the bowl to sprinkle!
                    </p>
                    <div className="mt-3 grid grid-cols-5 gap-2">
                      {INGREDIENTS.map((ing) => {
                        const scoops = mixIns.find((m) => m.id === ing.id)?.scoops ?? 0;
                        return (
                          <button
                            key={ing.id}
                            type="button"
                            aria-label={`Sprinkle ${ing.name} with the shaker bottle${scoops ? `, ${scoops} scoop${scoops > 1 ? "s" : ""} in` : ""}`}
                            aria-pressed={sprinkle?.id === ing.id}
                            onClick={() => openSprinkle(ing.id, ing.name)}
                            className={`relative flex flex-col items-center rounded-3xl px-0.5 py-2 transition active:scale-90 ${
                              sprinkle?.id === ing.id
                                ? "bg-[#ffe0ef] ring-[3px] ring-[var(--accent)]"
                                : scoops > 0
                                  ? "bg-[#ffe0ef]"
                                  : "bg-[var(--space-surface-alt)]"
                            }`}
                          >
                            <IngredientIcon id={ing.id} />
                            <span className="mt-0.5 text-center text-[11px] font-black leading-tight text-[var(--text)]">
                              {ing.name}
                            </span>
                            {scoops > 0 && (
                              <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-xs font-black text-white shadow">
                                ×{scoops}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        advance("magic", "activator", "Now the activator — pour a little magic!")
                      }
                      className="mt-3 w-full rounded-full bg-[var(--accent)] px-6 py-3.5 text-lg font-black text-[var(--on-accent)] shadow-md transition active:scale-95"
                    >
                      {mixIns.length > 0 ? "Add Activator →" : "Skip Magic, Add Activator →"}
                    </button>
                  </div>
                )}

                {phase === "activator" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">6. Activator magic!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      Activator is what turns glue into slime. Drag the little bottle over the bowl and pour — watch it clump together!
                    </p>
                    <button
                      type="button"
                      onClick={pourBurst}
                      className="mt-3 w-full rounded-full bg-[#9b5de5] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95"
                    >
                      Pour Activator!
                    </button>
                  </div>
                )}

                {phase === "knead" && (
                  <div className="mt-2">
                    <h2 className="text-xl font-black">7. Stir and knead!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      Keep dragging the spoon in circles until it pulls away from the bowl and becomes real slime!
                    </p>
                    <button
                      type="button"
                      onClick={stirBurst}
                      className="mt-3 w-full rounded-full bg-[#00b8a9] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95"
                    >
                      Knead!
                    </button>
                  </div>
                )}

                {phase === "done" && (
                  <div className="mt-2 text-center">
                    <h2 className="text-xl font-black">Your slime is ready!</h2>
                    <p className="mt-1 font-bold text-[var(--dim)]">
                      {kind} — made from glue, water, color
                      {mixIns.length > 0
                        ? `, ${mixIns.map((m) => (INGREDIENTS.find((i) => i.id === m.id)?.name ?? m.id).toLowerCase()).join(", ")}`
                        : ""}
                      , and activator. Poke it, then put it in a bottle!
                    </p>
                    <button
                      type="button"
                      onClick={openBottling}
                      className="mt-3 w-full rounded-full bg-[var(--accent)] px-6 py-3.5 text-lg font-black text-[var(--on-accent)] shadow-md transition active:scale-95"
                    >
                      Bottle It!
                    </button>
                  </div>
                )}
              </div>
              {/* scroll room so the last card clears the phone tab bar */}
              <div aria-hidden="true" className="h-14 shrink-0 md:hidden" />
            </section>
          </div>
        )}

        {view === "shelf" && (
          <section className="pb-8 pt-4">
            <h2 className="text-center text-2xl font-black sm:text-3xl">Your Slime Shelf</h2>
            <p className="mt-1 text-center text-base font-bold text-[var(--dim)]">
              Tap a bottle to take the slime out and play!
            </p>
            {slimesQuery.isPending ? (
              <p role="status" className="py-16 text-center text-lg font-extrabold text-[var(--dim)]">
                Opening the shelf…
              </p>
            ) : slimesQuery.isError ? (
              <div className="py-16 text-center">
                <p className="text-lg font-extrabold">Oh no, the shelf is stuck!</p>
                <button
                  type="button"
                  onClick={() => void slimesQuery.refetch()}
                  className="mt-4 rounded-full bg-[var(--accent)] px-7 py-3 text-lg font-black text-[var(--on-accent)]"
                >
                  Try Again
                </button>
              </div>
            ) : slimes.length === 0 ? (
              <div className="mx-auto mt-6 max-w-md rounded-[2rem] bg-[var(--surface)] p-8 text-center shadow-sm">
                <Bottle shape="jar" bottleColor="#c77dff" slimeColor="#ffe0ef" swirl={null}
                  mixIns={[]} className="mx-auto h-44 opacity-70" />
                <p className="mt-3 text-xl font-black">No slimes yet!</p>
                <p className="mt-1 font-bold text-[var(--dim)]">
                  Mix up your first slime and put it in a bottle.
                </p>
                <button
                  type="button"
                  onClick={() => setView("make")}
                  className="mt-5 rounded-full bg-[var(--accent)] px-8 py-3.5 text-xl font-black text-[var(--on-accent)] shadow-md transition active:scale-95"
                >
                  Make a Slime!
                </button>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {slimes.map((slime) => (
                  <button
                    key={slime.id}
                    type="button"
                    aria-label={`Take out ${slime.name}`}
                    onClick={() => takeOut(slime)}
                    className={`rounded-[2rem] bg-[var(--surface)] p-4 text-center shadow-sm transition active:scale-95 ${
                      slime.id === justSavedId ? "anim-pop-in ring-4 ring-[#ffd93d]" : ""
                    }`}
                  >
                    <Bottle
                      shape={slime.bottleShape}
                      bottleColor={slime.bottleColor}
                      slimeColor={slime.color}
                      swirl={slime.swirlColor}
                      mixIns={slime.ingredients}
                      className="mx-auto h-32 sm:h-48"
                    />
                    <span className="mt-1 block truncate text-lg font-black">{slime.name}</span>
                    <span className="block text-sm font-bold text-[var(--dim)]">
                      {typeName(slime.slimeType)} slime
                      {slime.ingredients.length > 0
                        ? ` · ${slime.ingredients
                            .map((m) => INGREDIENTS.find((i) => i.id === m.id)?.name ?? m.id)
                            .join(", ")}`
                        : ""}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {view === "play" && playing && (
          <section className="pb-6 pt-2 md:pb-8 md:pt-4">
            <div className="relative mx-auto max-w-3xl overflow-hidden rounded-[1.5rem] bg-[var(--surface)] p-3 shadow-sm sm:p-6 md:rounded-[2rem]">
              <div className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full bg-[#e5d4ff] opacity-70" aria-hidden="true" />
              <div className="pointer-events-none absolute -bottom-12 -right-8 h-40 w-40 rounded-full bg-[#ffe0ef] opacity-70" aria-hidden="true" />
              <h2 className="relative truncate text-center text-xl font-black sm:text-3xl">{playing.name}</h2>
              <p className="relative text-center text-sm font-bold text-[var(--dim)] md:text-base">
                Out of the bottle! Poke it, squish it, stretch it — drag it with your finger!
              </p>

              {/* Exactly one slime lives here: a single canvas in a fixed
                  aspect-ratio stage that clips its own contents, so it can
                  never spill over the buttons below. */}
              <div className="relative z-0 mx-auto aspect-[400/380] w-[min(100%,56dvh,540px)] overflow-hidden">
                <PlaySlime
                  key={playing.id}
                  color={playing.color}
                  swirl={playing.swirlColor}
                  type={playing.slimeType}
                  mixIns={playing.ingredients}
                  label={`${playing.name}, ${kindLabel(playing.color, playing.slimeType, playing.ingredients)} on a play mat`}
                  actionSignal={playAnim}
                  onPoke={() => {
                    sounds.pop();
                    setPokes((p) => p + 1);
                    spawnHearts();
                  }}
                  onLand={() => sounds.plop()}
                  onBubblePop={() => sounds.bubblePop()}
                />
                {floaters.map((f) => (
                  <span
                    key={f.id}
                    aria-hidden="true"
                    className="anim-float-up pointer-events-none absolute top-[34%] text-3xl font-black"
                    style={{ left: `${f.x}%`, color: f.c }}
                  >
                    ♥
                  </span>
                ))}
              </div>

              <p role="status" className="relative text-center text-lg font-extrabold">
                {pokes > 0 ? `Pokes: ${pokes} ${pokes >= 10 ? "— super squisher!" : ""}` : "Give it a poke!"}
              </p>

              <div className="relative z-10 mt-3 flex flex-wrap justify-center gap-2 sm:gap-3">
                {(
                  [
                    ["poke", "Poke!", "#ff5da2"],
                    ["squish", "Squish!", "#9b5de5"],
                    ["stretch", "Stretch!", "#4361ee"],
                    ["bounce", "Bounce!", "#00b8a9"],
                    ["bubble", "Blow a Bubble!", "#ff8c42"],
                  ] as [PlayAnim, string, string][]
                ).map(([anim, label, bg]) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => {
                      play(anim);
                      if (anim === "poke") spawnHearts();
                    }}
                    className="rounded-full px-4 py-2.5 text-base font-black text-white shadow-md transition active:scale-90 md:px-6 md:py-3 md:text-lg"
                    style={{ background: bg }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    sounds.plop();
                    setView("shelf");
                  }}
                  className="rounded-full bg-[var(--accent)] px-5 py-3 text-base font-black text-[var(--on-accent)] shadow-md transition active:scale-95 md:px-7 md:py-3.5 md:text-lg"
                >
                  Put It Back in the Bottle
                </button>
                <button
                  type="button"
                  onClick={() => setView("make")}
                  className="rounded-full bg-[var(--space-surface-alt)] px-5 py-3 text-base font-black md:px-6 md:py-3.5 md:text-lg"
                >
                  Make Another
                </button>
                {confirmToss ? (
                  <button
                    type="button"
                    disabled={toss.isPending}
                    onClick={() => toss.mutate(playing.id)}
                    className="rounded-full bg-[#ff4757] px-6 py-3.5 text-lg font-black text-white shadow-md transition active:scale-95 disabled:opacity-60"
                  >
                    Really toss it away?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmToss(true)}
                    className="rounded-full px-5 py-3.5 text-base font-black text-[var(--dim)]"
                  >
                    Toss it
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {view === "play" && !playing && (
          <div className="py-16 text-center">
            <p className="text-lg font-extrabold">That slime hopped away!</p>
            <button
              type="button"
              onClick={() => setView("shelf")}
              className="mt-4 rounded-full bg-[var(--accent)] px-7 py-3 text-lg font-black text-[var(--on-accent)]"
            >
              Back to My Bottles
            </button>
          </div>
        )}
      </main>

      {/* bottling sheet */}
      {bottling && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#4a235a]/50 p-0 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Put your slime in a bottle"
        >
          <div className="anim-pop-in max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-t-[2rem] bg-[var(--surface)] p-4 pb-safe text-[var(--text)] shadow-xl sm:rounded-[2rem] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black">Pick a bottle!</h2>
                <p className="font-bold text-[var(--dim)]">Choose its shape and color.</p>
              </div>
              <button
                type="button"
                aria-label="Close bottling"
                onClick={() => setBottling(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-xl font-black"
              >
                ×
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[0.85fr_1.15fr]">
              <div className="min-w-0 rounded-[1.75rem] bg-[var(--space-surface-alt)] p-3">
                <Bottle shape={bottleShape} bottleColor={bottleColor} slimeColor={color}
                  swirl={swirl} mixIns={mixIns} className="mx-auto h-36 sm:h-64" />
                <p className="truncate text-center text-lg font-black">{slimeName || kind}</p>
              </div>

              <div className="min-w-0">
                <h3 className="font-black">Bottle shape</h3>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {BOTTLE_SHAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={s.name}
                      aria-pressed={bottleShape === s.id}
                      onClick={() => {
                        setBottleShape(s.id);
                        sounds.pop();
                      }}
                      className={`min-w-0 rounded-3xl p-1.5 transition active:scale-90 ${
                        bottleShape === s.id
                          ? "bg-[#ffe0ef] ring-[3px] ring-[var(--accent)]"
                          : "bg-[var(--space-surface-alt)]"
                      }`}
                    >
                      <Bottle shape={s.id} bottleColor={bottleColor} slimeColor={color}
                        swirl={swirl} mixIns={[]} className="mx-auto h-16" />
                      <span className="block text-[11px] font-black leading-tight">
                        {s.name.replace(" Bottle", "").replace("Round ", "")}
                      </span>
                    </button>
                  ))}
                </div>

                <h3 className="mt-4 font-black">Bottle color</h3>
                <div className="mt-2 grid grid-cols-8 gap-2">
                  {BOTTLE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      aria-label={`${c.name} bottle`}
                      aria-pressed={bottleColor === c.hex}
                      onClick={() => {
                        setBottleColor(c.hex);
                        sounds.pop();
                      }}
                      className={`aspect-square w-full rounded-full transition active:scale-90 ${
                        bottleColor === c.hex
                          ? "ring-4 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]"
                          : ""
                      }`}
                      style={{
                        background: `radial-gradient(circle at 32% 28%, ${shade(c.hex, 0.5)}, ${c.hex} 65%)`,
                      }}
                    />
                  ))}
                </div>

                <label htmlFor="slime-name" className="mt-4 block font-black">
                  Name your slime
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    {...FIELDS.saveSlime.name}
                    id="slime-name"
                    aria-label="Name your slime"
                    value={slimeName}
                    onChange={(e) => {
                      setSlimeName(e.target.value);
                      setSaveError("");
                    }}
                    className="min-w-0 flex-1 rounded-full border-[3px] border-[var(--border)] bg-[var(--space-surface-alt)] px-5 py-3 text-lg font-extrabold text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    aria-label="Shuffle a fun name"
                    onClick={() => {
                      sounds.pop();
                      setSlimeName(
                        FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)] ?? "Squishy",
                      );
                    }}
                    className="shrink-0 rounded-full bg-[#ffd93d] px-5 py-3 text-base font-black text-[#6b4e00] transition active:scale-90"
                  >
                    Shuffle
                  </button>
                </div>
                {saveError && (
                  <p role="alert" className="mt-2 font-extrabold text-[#e03131]">
                    {saveError}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={save.isPending}
              onClick={() => {
                if (!slimeName.trim()) {
                  setSaveError("Give your slime a name first!");
                  return;
                }
                save.mutate();
              }}
              className="mt-4 w-full rounded-full bg-[var(--accent)] px-8 py-3.5 text-xl font-black text-[var(--on-accent)] shadow-md transition active:scale-[0.98] disabled:opacity-60 sm:mt-5 sm:py-4 sm:text-2xl"
            >
              {save.isPending ? "Pouring it in…" : "Put It in the Bottle!"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
