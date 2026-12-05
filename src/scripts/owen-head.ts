/**
 * Owen's head looks toward the cursor. The sprite is one row of 14 frames
 * (assets/owen-head):
 *   0 looking at you, 1–8 directions clockwise from straight up,
 *   9 wince, 10 teary, 11 annoyed, 12 sigh, 13 shocked.
 * With no cursor (or a still one) it glances around on its own. On touch
 * screens it looks toward where you touch and glances the way you scroll.
 * Clicks escalate within a few seconds: wince, then teary, then annoyed with
 * a cartoon vein, then a sigh, and back to normal. Sometimes that's too
 * much: his eyes go red and he fires two short laser beams before he sighs
 * it out. Playing the voice line
 * (any [data-play]) gets a shocked double-take.
 *
 * With `dare` (the homepage) it's a game in three levels, saved between
 * visits. Each level ends when you land a hit. A win is remembered for 30
 * days, then the game starts over.
 *   1. "Hit me." He dashes aside from the first three hits, taunting.
 *   2. "Bet you can't do it twice." The hit bounces off: glowing eyes, a
 *      charge, a flame aura. He teleports away from the next four.
 *   3. "Last one." Colours drift and, with no effort at all, he steps out
 *      from under the cursor (or a finger) for eight seconds, then tires.
 */
const DIRECTIONS = 8;
const WINCE = 9;
const TEARY = 10;
const ANNOYED = 11;
const SIGH = 12;
const SHOCKED = 13;
const NEAR = 48;
const IDLE_AFTER = 2800;
const WINCE_MS = 420;
const TEARY_MS = 1100;
const TEARY_AFTER_CLICKS = 3;
const ANNOY_AFTER_CLICKS = 5;
const CLICK_WINDOW_MS = 4000;
const ANNOYED_MS = 1800;
const RAGE_CHANCE = 0.4;
// Rage: charging, then firing, in ms; then the aftermath while he sighs.
const CHARGE = 900;
const FIRE = 1800;
const RAGE_MS = CHARGE + FIRE + 500;
// Where his eyes are in the annoyed frame, as shares of the head's width and
// height, so they hold at any size (96px in the corner, 144px on the 404).
const EYES = [37 / 96, 62 / 96];
const EYE_Y = 48 / 104;
const SIGH_MS = 1000;
const SHOCKED_MS = 1100;
const DASH_MS = 320;
const TELEPORT_MS = 170;
const CHARGE_MS = 900;
const ULTRA_MS = 8000;
// Bump the version when the game changes, so everyone plays it again.
const LEVEL_KEY = "owenabel-head-game-v1";
const WON_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const LEVELS = [
  {
    invite: "Hit me.",
    taunts: ["Missed me.", "Too slow.", "Nearly!"],
    caught: "Ow! Fine, you got me.",
  },
  {
    invite: "Bet you can't do it twice.",
    taunts: ["Nope.", "Over here.", "Yawn.", "Try harder."],
    caught: "Ow! Okay, okay.",
  },
  {
    invite: "Last one. Final form.",
    taunts: ["Mm.", "Relax.", "Barely moving.", "Breathe."],
    caught: "You win. Properly.",
  },
];
// Two shapes of the same flame, swapped rapidly so it flickers.
const FLAMES = [
  "M80 198C40 196 18 170 20 135C21 112 12 98 6 70C20 84 26 88 30 92C28 66 34 40 46 18C50 44 56 58 62 64C64 40 72 20 80 2C88 20 96 40 98 64C104 58 110 44 114 18C126 40 132 66 130 92C134 88 140 84 154 70C148 98 139 112 140 135C142 170 120 196 80 198Z",
  "M80 198C38 196 16 168 18 136C19 110 14 96 12 60C22 78 28 86 32 90C30 62 38 44 40 26C52 46 56 56 62 62C66 42 76 26 82 6C90 22 94 42 96 62C104 54 112 46 120 26C124 46 130 62 128 90C132 86 140 78 148 60C146 96 141 110 142 136C144 168 122 196 80 198Z",
];
const FLAME_SVG = `<svg viewBox="0 0 160 200" aria-hidden="true">${FLAMES.map(
  (d) =>
    `<g class="flame"><path d="${d}" class="flame-outer"/><path d="${d}" class="flame-inner" transform="translate(80 200) scale(0.7) translate(-80 -200)"/></g>`,
).join("")}</svg>`;

// Options: `rest` is the face it returns to (the 404 rests shocked) and
// `still` turns off looking around, so only clicks change the face.
// `dare` plays the catch-me game (see the top of this file).
export function mountOwenHead(
  head: HTMLElement,
  signal: AbortSignal,
  { rest = 0, still = false, dare = false } = {},
) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = rest;
  let lastMove = 0;
  let idleTimer = 0;
  let moodTimer = 0;
  let busy = false;
  let clicks: number[] = [];
  // The first time he loses it on a page, it's always the lasers.
  let lasered = false;

  const show = (next: number) => {
    if (next === frame) return;
    frame = next;
    head.style.setProperty("--frame", String(next));
  };

  const lookAt = (x: number, y: number) => {
    const rect = head.getBoundingClientRect();
    const dx = x - (rect.left + rect.width / 2);
    const dy = y - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < NEAR) return show(0);
    const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
    show(1 + (Math.round(angle / ((Math.PI * 2) / DIRECTIONS)) % DIRECTIONS));
  };

  // Glance in a random direction now and then, coming back to face the reader.
  const idle = () => {
    window.clearTimeout(idleTimer);
    if (reducedMotion.matches || still) return;
    idleTimer = window.setTimeout(
      () => {
        if (!busy && performance.now() - lastMove > IDLE_AFTER) {
          show(frame === 0 ? 1 + Math.floor(Math.random() * DIRECTIONS) : 0);
        }
        idle();
      },
      1400 + Math.random() * 1600,
    );
  };

  const settle = () => {
    busy = false;
    delete head.dataset.mood;
    show(rest);
  };

  const feel = (mood: string, next: number, ms: number, then: () => void) => {
    window.clearTimeout(moodTimer);
    busy = true;
    head.dataset.mood = mood;
    show(next);
    moodTimer = window.setTimeout(then, ms);
  };

  // Hold the anger, sigh it out, then relax.
  const coolDown = () => feel("sigh", SIGH, SIGH_MS, settle);

  // The game. `level` is 1–3 while it runs (0 when off or won); `dodges`
  // counts misses in this level. `x`, `y` are his offset from home.
  const bubble = head.querySelector<HTMLElement>("[data-head-bubble]");
  let level = 0;
  let dodges = 0;
  let x = 0;
  let y = 0;
  let dodgedAt = 0;
  let saidAt = 0;
  let sayTimer = 0;
  let homeTimer = 0;
  let levelTimer = 0;
  let aura: HTMLElement | undefined;
  const eyes = document.createElement("span");
  eyes.className = "head-eyes";
  head.append(eyes);
  if (dare && bubble && !reducedMotion.matches) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LEVEL_KEY);
      localStorage.removeItem("owenabel-head-level"); // the first release's key
    } catch {
      // Private mode: the game starts from level 1 every visit.
    }
    // Saved as the level reached ("2", "3") or the time of the win ("won:…").
    const wonAt = Number(saved?.startsWith("won:") ? saved.slice(4) : NaN);
    if (Date.now() - wonAt < WON_FOR_MS) level = 0;
    else level = Math.min(3, Math.max(1, Number(saved) || 1));
  }
  const mode = (state?: string) => {
    if (state) head.dataset.mode = state;
    else delete head.dataset.mode;
  };

  // Speak from his left unless the bubble would run off the screen there;
  // if neither side has room, take the roomier one and wrap.
  const place = () => {
    if (!bubble) return;
    bubble.style.maxWidth = "";
    const card = (head.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const left = (card?.left ?? 0) + head.offsetLeft + x;
    const roomLeft = left - 20;
    const roomRight = innerWidth - left - head.offsetWidth - 20;
    const right = bubble.offsetWidth > roomLeft && roomRight > roomLeft;
    head.toggleAttribute("data-bubble-right", right);
    bubble.style.maxWidth = `${Math.max(80, right ? roomRight : roomLeft)}px`;
  };

  const say = (text: string, ms = 1600) => {
    if (!bubble) return;
    saidAt = performance.now();
    bubble.textContent = text;
    place();
    bubble.dataset.show = "";
    window.clearTimeout(sayTimer);
    if (ms) sayTimer = window.setTimeout(() => delete bubble.dataset.show, ms);
  };
  const taunt = (ms = 900) => {
    const lines = LEVELS[level - 1]?.taunts ?? [];
    say(lines[Math.floor(Math.random() * lines.length)] ?? "", ms);
  };

  // Effects live on the card beside the head (or on the page) and remove themselves.
  const effect = (
    className: string,
    css: string,
    keyframes: Keyframe[],
    ms: number,
    delay = 0,
    card = head.offsetParent,
  ) => {
    if (!card) return;
    const el = document.createElement("span");
    el.className = className;
    el.style.cssText = css;
    card.append(el);
    el.animate(keyframes, {
      duration: ms,
      delay,
      easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
      fill: "backwards",
    }).finished.then(
      () => el.remove(),
      () => el.remove(),
    );
  };
  const centre = (atX: number, atY = 0) =>
    [
      head.offsetLeft + atX + head.offsetWidth / 2,
      head.offsetTop + atY + head.offsetHeight / 2,
    ] as const;
  const ghost = (atX: number, atY: number, opacity: number, ms: number) =>
    effect(
      "head-ghost",
      `left:${head.offsetLeft + atX}px;top:${head.offsetTop + atY}px;background-position:${getComputedStyle(head).backgroundPosition}`,
      [{ opacity }, { opacity: 0 }],
      ms,
    );

  // Where he was: afterimages, speed lines to where he went, and dust.
  const trail = (at: number, to: number) => {
    const lean = to < at ? -1 : 1;
    for (let index = 0; index < 3; index += 1) {
      ghost(at + (to - at) * index * 0.3, 0, 0.25 + index * 0.15, 260 + index * 60);
    }
    const [fromX, cy] = centre(at);
    const [toX] = centre(to);
    for (const [index, dy] of [-28, -6, 16, 34].entries()) {
      const width = Math.abs(toX - fromX) * (0.55 + Math.random() * 0.45);
      effect(
        "head-streak",
        `left:${lean < 0 ? toX : toX - width}px;top:${cy + dy}px;width:${width}px;transform-origin:${lean < 0 ? "left" : "right"}`,
        [
          { opacity: 0.9, transform: "scaleX(1)" },
          { opacity: 0, transform: "scaleX(0)" },
        ],
        220 + index * 40,
        index * 15,
      );
    }
    const base = head.offsetTop + head.offsetHeight - 10;
    for (let index = 0; index < 4; index += 1) {
      const size = 10 + Math.random() * 10;
      const cx = head.offsetLeft + at + head.offsetWidth * (0.25 + index * 0.17);
      effect(
        "head-dust",
        `left:${cx - size / 2}px;top:${base - size / 2}px;width:${size}px;height:${size}px`,
        [
          { opacity: 0.3, transform: "translate(0, 0) scale(0.4)" },
          {
            opacity: 0,
            transform: `translate(${-lean * (10 + Math.random() * 26)}px, ${-(6 + Math.random() * 16)}px) scale(1.8)`,
          },
        ],
        560 + Math.random() * 260,
        index * 20,
      );
    }
  };

  // Instant transmission: short lines flare sideways where he vanishes and
  // again where he appears, with no path between.
  const flare = (atX: number, delay = 0) => {
    const [cx, cy] = centre(atX);
    for (const dy of [-34, -16, 0, 18, 36]) {
      const width = 34 + Math.random() * 34;
      effect(
        "head-streak",
        `left:${cx - width / 2}px;top:${cy + dy}px;width:${width}px`,
        [
          { opacity: 1, transform: "scaleX(0.1)" },
          { opacity: 0, transform: "scaleX(1.6)" },
        ],
        240,
        delay,
      );
    }
  };

  const moveTo = (toX: number, toY: number) => {
    x = toX;
    y = toY;
    head.style.translate = `${x}px ${y}px`;
    if (aura) aura.style.translate = `${x}px ${y}px`;
    place();
  };

  // Level 1: crouch, stretch into a leaning hop, squash on landing, then
  // look back at the reader.
  const dash = (to: number, ms = DASH_MS) => {
    const from = x;
    const fromY = y;
    const lean = to < from ? -1 : 1;
    moveTo(to, 0);
    trail(from, to);
    head.animate(
      [
        { translate: `${from}px ${fromY}px`, rotate: "0deg", scale: "1 1" },
        { translate: `${from}px ${fromY + 4}px`, rotate: "0deg", scale: "1.12 0.88", offset: 0.12 },
        {
          translate: `${(from + to) / 2}px -16px`,
          rotate: `${lean * 14}deg`,
          scale: "1.18 0.9",
          offset: 0.5,
        },
        { translate: `${to}px 3px`, rotate: "0deg", scale: "1.1 0.9", offset: 0.82 },
        { translate: `${to}px 0`, rotate: "0deg", scale: "1 1" },
      ],
      { duration: ms, easing: "ease-out" },
    );
    if (level !== 3) show(to < from ? 3 : 7);
  };

  // Level 2: he squeezes to a sliver and the sliver reappears at the new
  // spot, aura and all. Half the time it's a streak, half a transmission.
  const teleport = (to: number) => {
    const from = x;
    const fromY = y;
    moveTo(to, 0);
    if (Math.random() < 0.5) trail(from, to);
    else {
      flare(from);
      flare(to, TELEPORT_MS * 0.5);
    }
    const zip: Keyframe[] = [
      { translate: `${from}px ${fromY}px`, scale: "1 1" },
      { translate: `${from}px ${fromY}px`, scale: "0.06 1.3", offset: 0.45 },
      { translate: `${to}px 0`, scale: "0.06 1.3", offset: 0.55 },
      { translate: `${to}px 0`, scale: "1 1" },
    ];
    head.animate(zip, { duration: TELEPORT_MS });
    aura?.animate(zip, { duration: TELEPORT_MS });
  };

  // Somewhere along the card at least a head's width from here.
  const nextSpot = () => {
    const room = head.offsetLeft;
    const gap = head.offsetWidth * 1.2;
    const spots = [-room, -room * 0.66, -room * 0.33, 0].filter(
      (spot) => Math.abs(spot - x) >= gap,
    );
    return spots[Math.floor(Math.random() * spots.length)] ?? (x < -room / 2 ? 0 : -room);
  };

  const wearAura = (kind: "flame" | "ultra") => {
    const card = head.offsetParent;
    if (!card) return;
    aura?.remove();
    aura = document.createElement("span");
    aura.className = `head-aura head-aura-${kind}`;
    aura.innerHTML = FLAME_SVG;
    aura.style.left = `${head.offsetLeft + head.offsetWidth / 2 - 80}px`;
    aura.style.top = `${head.offsetTop + head.offsetHeight - 178}px`;
    aura.style.translate = `${x}px ${y}px`;
    card.append(aura);
    aura.animate(
      [
        { opacity: 0, scale: "0.3" },
        { opacity: 1, scale: "1.25", offset: 0.6 },
        { opacity: 1, scale: "1" },
      ],
      { duration: kind === "flame" ? 380 : 900, easing: "ease-out" },
    );
  };
  const dropAura = () => {
    const leaving = aura;
    aura = undefined;
    leaving
      ?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" })
      .finished.then(
        () => leaving.remove(),
        () => leaving.remove(),
      );
  };

  // Level 2 starts: the hit bounces off. His eyes light up, he shakes while
  // lines of energy gather in, then the aura bursts out with a ring.
  const powerUp = () => {
    busy = true;
    show(0);
    mode("charging");
    say("Oh, it's like that?", CHARGE_MS);
    const shake: Keyframe[] = [];
    for (let index = 0; index < 14; index += 1) {
      shake.push({ translate: `${x + (index % 2 ? 2 : -2)}px ${(index % 3) - 1}px` });
    }
    head.animate([...shake, { translate: `${x}px 0` }], { duration: CHARGE_MS });
    const [cx, cy] = centre(x);
    for (let index = 0; index < 12; index += 1) {
      effect(
        "head-charge",
        `left:${cx}px;top:${cy}px;rotate:${Math.random() * 360}deg`,
        [
          { opacity: 0, transform: "translateX(110px) scaleX(1)" },
          { opacity: 1, offset: 0.3 },
          { opacity: 0, transform: "translateX(36px) scaleX(0.3)" },
        ],
        300,
        (index / 12) * CHARGE_MS * 0.75,
      );
    }
    levelTimer = window.setTimeout(() => {
      mode("flame");
      wearAura("flame");
      effect(
        "head-ring",
        `left:${cx - 50}px;top:${cy - 50}px`,
        [
          { opacity: 1, transform: "scale(0.4)" },
          { opacity: 0, transform: "scale(2.8)" },
        ],
        520,
      );
      say("Can't touch me.", 1400);
    }, CHARGE_MS);
  };

  // Level 3: no charge, no shout. A calm silver-blue aura with sparks
  // drifting up off it, and for a while he steps just far enough out of the
  // way of the cursor or finger, then tires.
  let sparks = 0;
  const ultra = () => {
    busy = true;
    show(0);
    mode("ultra");
    wearAura("ultra");
    say("Now I'm not even trying.", 1800);
    sparks = window.setInterval(() => {
      const [cx, cy] = centre(x, y);
      effect(
        "head-spark",
        `left:${cx + (Math.random() - 0.5) * 120}px;top:${cy + 20 + Math.random() * 40}px;height:${6 + Math.random() * 10}px`,
        [
          { opacity: 0, transform: "translateY(0)" },
          { opacity: 1, offset: 0.2 },
          { opacity: 0, transform: `translateY(${-70 - Math.random() * 60}px)` },
        ],
        700 + Math.random() * 400,
      );
    }, 90);
    levelTimer = window.setTimeout(() => {
      window.clearInterval(sparks);
      mode("spent");
      dropAura();
      moveTo(0, 0);
      say("Okay. That was everything I had.", 2400);
    }, ULTRA_MS);
  };

  // Step the least distance that puts (px, py) just outside his reach. If
  // the card's edge is in the way, he transmits to the far side instead.
  const sidestep = (px: number, py: number) => {
    const card = (head.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    if (!card) return;
    const [hx, hy] = centre(x, y);
    const dx = card.left + hx - px;
    const dy = card.top + hy - py;
    const reach = head.offsetWidth * 0.62;
    const distance = Math.hypot(dx, dy);
    if (distance >= reach) return;
    const angle = distance < 1 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);
    const push = reach + 10 - distance;
    const nx = Math.min(
      card.width - head.offsetLeft - head.offsetWidth,
      Math.max(-head.offsetLeft, x + Math.cos(angle) * push),
    );
    const ny = Math.min(50, Math.max(-50, y + Math.sin(angle) * push));
    const [fromX, fromY] = [x, y];
    const now = performance.now();
    if (Math.hypot(nx - x - Math.cos(angle) * push, ny - y - Math.sin(angle) * push) > 4) {
      flare(x);
      moveTo(nextSpot(), 0);
      flare(x, 60);
    } else moveTo(nx, ny);
    // Afterimages strung along the step, lingering: the one he left first
    // is the clearest, as if he were still there.
    if (now - dodgedAt > 60) {
      for (const [index, along] of [0, 0.4, 0.75].entries()) {
        ghost(
          fromX + (x - fromX) * along,
          fromY + (y - fromY) * along,
          0.55 - index * 0.13,
          800 - index * 120,
        );
      }
    }
    dodgedAt = now;
    if (now - saidAt > 2600 && Math.random() < 0.3) taunt(1000);
  };

  const wander = () => {
    window.clearTimeout(homeTimer);
    homeTimer = window.setTimeout(() => {
      if (level === 1 && x) {
        dash(0, 600);
        say("Scared?", 2200);
      } else if (level === 2 && head.dataset.mode === "flame" && x) teleport(0);
    }, 6000);
  };

  const dodge = (event: PointerEvent) => {
    if (!level || event.button > 0) return;
    const state = head.dataset.mode;
    delete head.dataset.dare;
    if (level === 1 && dodges < 3) {
      dodgedAt = performance.now();
      dash(nextSpot());
      say(LEVELS[0]?.taunts[dodges] ?? "");
      dodges += 1;
      wander();
    } else if (level === 2 && !state) {
      dodgedAt = performance.now();
      powerUp();
    } else if (level === 2 && state === "flame" && dodges < 4) {
      dodgedAt = performance.now();
      teleport(nextSpot());
      if (Math.random() < 0.6) taunt();
      dodges += 1;
      wander();
    } else if (level === 3 && !state) {
      dodgedAt = performance.now();
      ultra();
      sidestep(event.clientX, event.clientY);
    } else if (level === 3 && state === "ultra") {
      sidestep(event.clientX, event.clientY);
    }
  };

  // The laser, made on the spot: no audio files. A rising hum while he
  // charges, two detuned saws through a low-pass with a wobble while he
  // fires, and a low thump when it lands.
  let audio: AudioContext | undefined;
  const sound = (delay: number, length: number, peak: number) => {
    audio ??= new AudioContext();
    const start = audio.currentTime + delay;
    const end = start + length;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(peak, start + Math.min(0.03, length / 4));
    volume.gain.setValueAtTime(peak, Math.max(start, end - 0.15));
    volume.gain.linearRampToValueAtTime(0, end);
    volume.connect(audio.destination);
    return { context: audio, start, end, volume };
  };
  const tone = (
    type: OscillatorType,
    from: number,
    to: number,
    delay: number,
    length: number,
    peak: number,
  ) => {
    const { context, start, end, volume } = sound(delay, length, peak);
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, end);
    osc.connect(volume);
    osc.start(start);
    osc.stop(end);
  };
  const zap = (delay: number, length: number) => {
    const { context, start, end, volume } = sound(delay, length, 0.05);
    const filter = context.createBiquadFilter();
    filter.frequency.value = 2400;
    filter.connect(volume);
    const wobble = context.createOscillator();
    const depth = context.createGain();
    wobble.frequency.value = 28;
    depth.gain.value = 60;
    wobble.connect(depth);
    for (const detune of [-12, 12]) {
      const saw = context.createOscillator();
      saw.type = "sawtooth";
      saw.detune.value = detune;
      saw.frequency.setValueAtTime(1400, start);
      saw.frequency.exponentialRampToValueAtTime(220, end);
      depth.connect(saw.frequency);
      saw.connect(filter);
      saw.start(start);
      saw.stop(end);
    }
    wobble.start(start);
    wobble.stop(end);
  };

  // Too angry, a short film in four parts. He charges: the page dims
  // around him, he trembles and leans in, and a flare crosses his eyes.
  // He fires: two beams rake across the table, scorching a trail, and
  // each row they cross ghosts and jolts. It lands: one inverted frame,
  // a white flash, a jolt with a red and cyan split. Then smoke rises from
  // the trail, the light comes back, and he sighs it out.
  const rageTimers: number[] = [];
  let rageFrame = 0;
  const later = (ms: number, run: () => void) => rageTimers.push(window.setTimeout(run, ms));
  // Effects over the whole page; `page` ones sit in the document so they
  // stay put if it scrolls.
  const overlay = (className: string, css: string, keyframes: Keyframe[], ms: number, delay = 0) =>
    effect(`head-fx ${className}`, css, keyframes, ms, delay, document.body);
  // Tell the koi under the page: `panic` (0–3) or `scare` at a viewport point.
  const koi = (kind: string, detail: unknown) =>
    window.dispatchEvent(new CustomEvent(`koi:${kind}`, { detail }));
  const eyesAt = () => {
    const box = head.getBoundingClientRect();
    return EYES.map((eyeX) => [box.left + eyeX * box.width, box.top + EYE_Y * box.height]);
  };

  const rage = (then = coolDown) => {
    lasered = true;
    rageTimers.length = 0;
    feel("rage", ANNOYED, RAGE_MS, then);
    koi("panic", 1.2);
    const main = head.closest("main");
    const [[ex, ey]] = eyesAt();
    overlay(
      "head-vignette",
      `--x:${ex + 12}px;--y:${ey}px`,
      [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
      CHARGE + FIRE + 1400,
    );
    head.animate(
      [
        { scale: 1, rotate: "0deg" },
        { rotate: "-2deg", offset: 0.1 },
        { rotate: "2deg", offset: 0.16 },
        { rotate: "-2deg", offset: 0.22 },
        { scale: 1.14, rotate: "0deg", offset: CHARGE / (CHARGE + FIRE) },
        { scale: 1.14, offset: 0.97 },
        { scale: 1 },
      ],
      { duration: CHARGE + FIRE, easing: "ease-out" },
    );
    tone("sine", 110, 640, 0, CHARGE / 1000, 0.035);

    later(CHARGE - 120, () => {
      for (const [fx, fy] of eyesAt())
        overlay(
          "head-flare",
          `left:${fx}px;top:${fy}px`,
          [
            { opacity: 0, transform: "scaleX(0)" },
            { opacity: 1, transform: "scaleX(1)", offset: 0.3 },
            { opacity: 0, transform: "scaleX(1.4)" },
          ],
          420,
        );
    });

    later(CHARGE, () => {
      zap(0, FIRE / 1000);
      koi("panic", 2.5);
      main?.animate(
        Array.from({ length: 12 }, (_, i) => ({
          translate:
            i % 11
              ? `${Math.round(Math.random() * 4 - 2)}px ${Math.round(Math.random() * 3 - 1.5)}px`
              : "0 0",
        })),
        { duration: FIRE },
      );

      // The path: an S across the table, or down and left when it's off screen.
      const table = document.querySelector(".hero .ledger")?.getBoundingClientRect();
      const [[sx, sy]] = eyesAt();
      const onScreen = table && table.bottom > 60 && table.top < innerHeight - 60;
      const top = onScreen ? Math.max(table.top + 14, 20) : sy + 40;
      const bottom = onScreen ? Math.min(table.bottom - 14, innerHeight - 20) : sy + 200;
      const left = onScreen ? table.left + table.width * 0.12 : sx - 230;
      const width = onScreen ? Math.min(table.width * 0.6, 520) : 140;
      const path = (t: number) => [
        left + width * (t + 0.35 * Math.sin(t * Math.PI * 2)),
        top + (bottom - top) * t,
      ];

      const rows = [...document.querySelectorAll<HTMLElement>(".hero .ledger tr")];
      const hit = new Set<HTMLElement>();
      const beams = EYES.map(() => {
        const beam = document.createElement("span");
        beam.className = "head-fx head-laser";
        document.body.append(beam);
        return beam;
      });
      const spark = document.createElement("span");
      spark.className = "head-fx head-hit";
      document.body.append(spark);
      const trail: number[][] = [];
      const started = performance.now();
      let scorchedAt = 0;

      const frame = (now: number) => {
        const t = Math.min(1, (now - started) / FIRE);
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const [tx, ty] = path(eased);
        const reach = Math.min(1, (now - started) / 140);
        eyesAt().forEach(([bx, by], i) => {
          const dx = tx + (i ? 10 : -10) - bx;
          const dy = ty - by;
          beams[i].style.width = `${Math.hypot(dx, dy) * reach}px`;
          beams[i].style.transform =
            `translate(${bx}px, ${by}px) rotate(${Math.atan2(dy, dx)}rad) scaleY(${0.7 + Math.random() * 0.7})`;
        });
        spark.style.transform = `translate(${tx}px, ${ty}px) scale(${reach * (0.8 + Math.random() * 0.5)})`;
        if (reach === 1 && now - scorchedAt > 34) {
          scorchedAt = now;
          trail.push([tx + scrollX, ty + scrollY]);
          // The water boils where the beams pass, and the fish flee it.
          if (trail.length % 6 === 1) koi("scare", { x: tx, y: ty });
          overlay(
            "head-scorch",
            `left:${tx + scrollX}px;top:${ty + scrollY}px;rotate:${Math.random() * 60 - 30}deg`,
            [
              { opacity: 0 },
              { opacity: 0.7, offset: 0.05 },
              { opacity: 0.5, offset: 0.6 },
              { opacity: 0 },
            ],
            FIRE + 2200 - (now - started),
          );
        }
        for (const row of rows) {
          const box = row.getBoundingClientRect();
          if (hit.has(row) || ty < box.top || ty > box.bottom) continue;
          hit.add(row);
          row.animate(
            [
              {
                opacity: 0.35,
                translate: "-5px 0",
                filter:
                  "drop-shadow(3px 0 rgba(255, 40, 30, 0.6)) drop-shadow(-3px 0 rgba(0, 200, 255, 0.6))",
              },
              { translate: "4px 0", offset: 0.2 },
              { opacity: 0.7, translate: "-2px 0", offset: 0.45 },
              { opacity: 1, translate: "0 0", filter: "none" },
            ],
            { duration: 520, easing: "ease-out" },
          );
        }
        if (t < 1) {
          rageFrame = requestAnimationFrame(frame);
          return;
        }
        for (const el of [...beams, spark])
          el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120 }).finished.then(
            () => el.remove(),
            () => el.remove(),
          );
        land(tx, ty, trail);
      };
      rageFrame = requestAnimationFrame(frame);
    });
  };

  // The impact frame, then the aftermath.
  const land = (tx: number, ty: number, trail: number[][]) => {
    tone("sine", 130, 38, 0, 0.45, 0.12);
    koi("panic", 3);
    koi("scare", { x: tx, y: ty });
    overlay(
      "head-flash head-invert",
      "",
      [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
      90,
    );
    overlay("head-flash", "", [{ opacity: 0.5 }, { opacity: 0 }], 260, 80);
    for (const [size, delay] of [
      [1, 0],
      [1.8, 60],
    ])
      overlay(
        "head-impact",
        `left:${tx}px;top:${ty}px`,
        [
          { opacity: 1, transform: "scale(0.3)" },
          { opacity: 0, transform: `scale(${2.6 * size})` },
        ],
        480,
        delay,
      );
    head.closest("main")?.animate(
      [
        {
          translate: "-6px 3px",
          filter:
            "drop-shadow(5px 0 rgba(255, 40, 30, 0.5)) drop-shadow(-5px 0 rgba(0, 200, 255, 0.5))",
        },
        { translate: "5px -3px", offset: 0.2 },
        { translate: "-3px 2px", offset: 0.45 },
        { translate: "1px 0", offset: 0.7 },
        { translate: "0 0", filter: "none" },
      ],
      { duration: 460, easing: "ease-out" },
    );
    trail.forEach(([px, py], i) => {
      if (i % 3) return;
      overlay(
        "head-smoke",
        `left:${px}px;top:${py}px`,
        [
          { opacity: 0, transform: "translate(0, 0) scale(0.6)" },
          { opacity: 0.5, offset: 0.2 },
          { opacity: 0, transform: `translate(${Math.random() * 16 - 8}px, -48px) scale(2.4)` },
        ],
        1600,
        200 + i * 12,
      );
    });
  };

  const caught = () => {
    const was = level;
    level = was === 3 ? 0 : was + 1;
    dodges = 0;
    window.clearTimeout(homeTimer);
    try {
      localStorage.setItem(LEVEL_KEY, level ? String(level) : `won:${Date.now()}`);
    } catch {
      // The game starts over next visit.
    }
    mode();
    dropAura();
    say(LEVELS[was - 1]?.caught ?? "", 2200);
    const home = () => {
      settle();
      if (x || y) dash(0, 700);
      if (level) levelTimer = window.setTimeout(invite, 2600);
    };
    // Beating the last level: he takes it badly, and the lasers are the finale.
    if (was === 3) feel("wince", WINCE, 900, () => rage(() => feel("sigh", SIGH, SIGH_MS, home)));
    else feel("wince", WINCE, 900, home);
  };

  const poke = (event: MouseEvent) => {
    // A touch keeps its click on the head even after he's dashed off.
    const state = head.dataset.mode;
    if (state === "charging" || state === "ultra" || performance.now() - dodgedAt < 700) return;
    // Enter or Space (a click with no pointer) can't be dodged: it lands.
    const keyboard = event.detail === 0;
    if (level && (keyboard || (head.dataset.dare === undefined && (dodges > 0 || state))))
      return caught();
    if (level) return;
    const mood = head.dataset.mood;
    if (mood === "annoyed" || mood === "rage" || mood === "sigh") return;
    const now = performance.now();
    clicks = [...clicks.filter((at) => now - at < CLICK_WINDOW_MS), now];
    if (clicks.length >= ANNOY_AFTER_CLICKS) {
      clicks = [];
      if (!reducedMotion.matches && (!lasered || Math.random() < RAGE_CHANCE)) rage();
      else {
        feel("annoyed", ANNOYED, ANNOYED_MS, coolDown);
        koi("panic", 0.8);
      }
    } else if (clicks.length >= TEARY_AFTER_CLICKS) {
      feel("teary", TEARY, TEARY_MS, settle);
    } else {
      feel("wince", WINCE, WINCE_MS, settle);
    }
  };

  // Dare them to start a level, once the homepage intro has handed over.
  const invite = () => {
    if (signal.aborted || !level) return;
    if (document.documentElement.dataset.intro) return void window.setTimeout(invite, 300);
    levelTimer = window.setTimeout(() => {
      if (signal.aborted || !level) return;
      head.dataset.dare = "";
      say(LEVELS[level - 1]?.invite ?? "", 0);
    }, 900);
  };

  document.addEventListener(
    "pointermove",
    (event) => {
      if (still || event.pointerType !== "mouse" || reducedMotion.matches) return;
      // Powered up, he doesn't wait to be hit: the cursor gets near, he's gone.
      const state = head.dataset.mode;
      if (state === "ultra") return sidestep(event.clientX, event.clientY);
      if (state === "flame" && dodges < 4) {
        const rect = head.getBoundingClientRect();
        const near = Math.hypot(
          event.clientX - (rect.left + rect.width / 2),
          event.clientY - (rect.top + rect.height / 2),
        );
        if (near < rect.width * 0.75 && performance.now() - dodgedAt > 220) {
          dodgedAt = performance.now();
          teleport(nextSpot());
          if (Math.random() < 0.6) taunt();
          dodges += 1;
          wander();
        }
        return;
      }
      if (busy) return;
      lastMove = performance.now();
      lookAt(event.clientX, event.clientY);
    },
    { passive: true, signal },
  );
  // Phones have no cursor: the head looks toward where you touch the page,
  // and glances the way you scroll, then settles back to face you.
  let settleTimer = 0;
  const glance = (next: () => void, ms: number) => {
    if (still || busy || reducedMotion.matches) return;
    lastMove = performance.now();
    next();
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => !busy && show(0), ms);
  };
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType === "mouse" || head.contains(event.target as Node)) return;
      glance(() => lookAt(event.clientX, event.clientY), 1400);
    },
    { passive: true, signal },
  );
  let lastY = window.scrollY;
  let onScreen = false;
  const seen = new IntersectionObserver(([entry]) => (onScreen = Boolean(entry?.isIntersecting)));
  seen.observe(head);
  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY;
      const delta = y - lastY;
      lastY = y;
      if (!onScreen || Math.abs(delta) < 4 || matchMedia("(hover: hover)").matches) return;
      // Frame 5 looks down, frame 1 looks up.
      glance(() => show(delta > 0 ? 5 : 1), 500);
    },
    { passive: true, signal },
  );
  head.addEventListener("click", poke, { signal });
  head.addEventListener("pointerdown", dodge, { signal });
  document.addEventListener(
    "click",
    (event) => {
      const mood = head.dataset.mood;
      const played = event.target instanceof Element && event.target.closest("[data-play]");
      if (played && mood !== "annoyed" && mood !== "rage" && mood !== "sigh")
        feel("shocked", SHOCKED, SHOCKED_MS, settle);
    },
    { signal },
  );
  signal.addEventListener("abort", () => {
    window.clearTimeout(idleTimer);
    window.clearTimeout(moodTimer);
    window.clearTimeout(settleTimer);
    window.clearTimeout(sayTimer);
    window.clearTimeout(homeTimer);
    window.clearTimeout(levelTimer);
    window.clearInterval(sparks);
    seen.disconnect();
    for (const timer of rageTimers) window.clearTimeout(timer);
    cancelAnimationFrame(rageFrame);
    for (const el of document.querySelectorAll(".head-fx")) el.remove();
    void audio?.close();
  });

  // Show the head once the sheet has decoded, so it never appears half-loaded.
  const sheet = new Image();
  sheet.src = "/owen-head-sprite.webp";
  void sheet.decode().then(() => {
    if (signal.aborted) return;
    head.dataset.ready = "true";
    idle();
    if (level) invite();
  });
}
