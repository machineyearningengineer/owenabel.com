/**
 * Owen's head looks toward the cursor. The sprite is one row of 14 frames
 * (assets/owen-head):
 *   0 looking at you, 1–8 directions clockwise from straight up,
 *   9 wince, 10 teary, 11 annoyed, 12 sigh, 13 shocked.
 * With no cursor (or a still one) it glances around on its own. On touch
 * screens it looks toward where you touch and glances the way you scroll.
 * Clicks escalate within a few seconds: wince, then teary, then annoyed with
 * a cartoon vein, then a sigh, and back to normal. Playing the voice line
 * (any [data-play]) gets a shocked double-take.
 *
 * With `dare` (the homepage), until someone has caught him once, he says
 * "Hit me." and dashes aside from the first three hits, taunting each miss.
 * The fourth lands. Now and then a hit powers him up instead (glowing eyes,
 * a charge, a flame aura) and for a few seconds nothing can touch him.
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
const SIGH_MS = 1000;
const SHOCKED_MS = 1100;
const TAUNTS = ["Missed me.", "Too slow.", "Nearly!"];
const DASH_MS = 320;
const CAUGHT_KEY = "owenabel-head-caught";
// Now and then a hit powers him up instead: his eyes glow, he shakes while
// energy gathers in, then bursts into a flame aura. For a few seconds he
// teleports away from every hit (and on a mouse, from the cursor itself).
const POWER_CHANCE = 0.15;
const CHARGE_MS = 900;
const POWER_MS = 6000;
const POWER_DASH_MS = 170;
// Two shapes of the same flame, swapped rapidly so it flickers.
const FLAMES = [
  "M80 198C40 196 18 170 20 135C21 112 12 98 6 70C20 84 26 88 30 92C28 66 34 40 46 18C50 44 56 58 62 64C64 40 72 20 80 2C88 20 96 40 98 64C104 58 110 44 114 18C126 40 132 66 130 92C134 88 140 84 154 70C148 98 139 112 140 135C142 170 120 196 80 198Z",
  "M80 198C38 196 16 168 18 136C19 110 14 96 12 60C22 78 28 86 32 90C30 62 38 44 40 26C52 46 56 56 62 62C66 42 76 26 82 6C90 22 94 42 96 62C104 54 112 46 120 26C124 46 130 62 128 90C132 86 140 78 148 60C146 96 141 110 142 136C144 168 122 196 80 198Z",
];
const AURA_SVG = `<svg viewBox="0 0 160 200" aria-hidden="true">${FLAMES.map(
  (d) =>
    `<g class="flame"><path d="${d}" class="flame-outer"/><path d="${d}" class="flame-inner" transform="translate(80 200) scale(0.7) translate(-80 -200)"/></g>`,
).join("")}</svg>`;
const POWER_TAUNTS = ["Nope.", "Too slow.", "Yawn.", "Over here.", "Try harder."];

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

  // The dare. `dodges` counts misses so far; -1 means the game is off.
  const bubble = head.querySelector<HTMLElement>("[data-head-bubble]");
  let dodges = -1;
  let x = 0;
  let dodgedAt = 0;
  let sayTimer = 0;
  let homeTimer = 0;
  let powerTimer = 0;
  let poweredUntil = 0;
  const powered = () => performance.now() < poweredUntil;
  if (dare) {
    const eyes = document.createElement("span");
    eyes.className = "head-eyes";
    head.append(eyes);
  }
  if (dare && bubble && !reducedMotion.matches) {
    try {
      if (!localStorage.getItem(CAUGHT_KEY)) dodges = 0;
    } catch {
      dodges = 0;
    }
  }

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
    bubble.textContent = text;
    place();
    bubble.dataset.show = "";
    window.clearTimeout(sayTimer);
    if (ms) sayTimer = window.setTimeout(() => delete bubble.dataset.show, ms);
  };

  // Effects live on the card beside the head and remove themselves.
  const effect = (className: string, css: string, keyframes: Keyframe[], ms: number, delay = 0) => {
    const card = head.offsetParent;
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
  const centre = (at: number) =>
    [head.offsetLeft + at + head.offsetWidth / 2, head.offsetTop + head.offsetHeight / 2] as const;

  // Where he was: afterimages, speed lines to where he went, and dust.
  const trail = (at: number, to: number, lean: number) => {
    const frame = getComputedStyle(head).backgroundPosition;
    for (let index = 0; index < 3; index += 1) {
      effect(
        "head-ghost",
        `left:${head.offsetLeft + at + (to - at) * index * 0.3}px;top:${head.offsetTop}px;background-position:${frame}`,
        [{ opacity: 0.25 + index * 0.15 }, { opacity: 0 }],
        260 + index * 60,
      );
    }
    const [fromX, y] = centre(at);
    const [toX] = centre(to);
    for (const [index, dy] of [-28, -6, 16, 34].entries()) {
      const width = Math.abs(toX - fromX) * (0.55 + Math.random() * 0.45);
      const left = lean < 0 ? toX : toX - width;
      effect(
        "head-streak",
        `left:${left}px;top:${y + dy}px;width:${width}px;transform-origin:${lean < 0 ? "left" : "right"}`,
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
      const dx = -lean * (10 + Math.random() * 26);
      const dy = -(6 + Math.random() * 16);
      effect(
        "head-dust",
        `left:${cx - size / 2}px;top:${base - size / 2}px;width:${size}px;height:${size}px`,
        [
          { opacity: 0.3, transform: "translate(0, 0) scale(0.4)" },
          { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(1.8)` },
        ],
        560 + Math.random() * 260,
        index * 20,
      );
    }
  };

  // Dash sideways: crouch, stretch into a leaning hop, squash on landing,
  // then look back at the reader.
  const dash = (to: number, ms = DASH_MS) => {
    const from = x;
    const lean = to < from ? -1 : 1;
    x = to;
    head.style.translate = `${to}px 0`;
    place();
    trail(from, to, lean);
    head.animate(
      [
        { translate: `${from}px 0`, rotate: "0deg", scale: "1 1" },
        { translate: `${from}px 4px`, rotate: "0deg", scale: "1.12 0.88", offset: 0.12 },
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
    show(to < from ? 3 : 7);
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

  // Powered up he doesn't dash, he teleports: squeezes to a sliver, and
  // the sliver reappears at the new spot, aura and all.
  let aura: HTMLElement | undefined;
  const teleport = (to: number) => {
    const from = x;
    x = to;
    head.style.translate = `${to}px 0`;
    place();
    trail(from, to, to < from ? -1 : 1);
    const zip: Keyframe[] = [
      { translate: `${from}px 0`, scale: "1 1" },
      { translate: `${from}px 0`, scale: "0.06 1.3", offset: 0.45 },
      { translate: `${to}px 0`, scale: "0.06 1.3", offset: 0.55 },
      { translate: `${to}px 0`, scale: "1 1" },
    ];
    head.animate(zip, { duration: POWER_DASH_MS });
    if (aura) {
      aura.style.translate = `${to}px 0`;
      aura.animate(zip, { duration: POWER_DASH_MS });
    }
  };

  const powerDodge = () => {
    if (head.dataset.powered !== "on") return;
    dodgedAt = performance.now();
    teleport(nextSpot());
    if (Math.random() < 0.6)
      say(POWER_TAUNTS[Math.floor(Math.random() * POWER_TAUNTS.length)] ?? "", 900);
  };

  const powerDown = () => {
    poweredUntil = 0;
    delete head.dataset.powered;
    settle();
    say("Phew. Normal again.", 1800);
    if (dodges < 0 && x) window.setTimeout(() => dash(0, 600), 900);
  };

  // The hit bounces off. His eyes light up, he shakes while lines of energy
  // gather in, then the aura bursts out with a ring.
  const powerUp = () => {
    const card = head.offsetParent;
    if (!card) return;
    poweredUntil = performance.now() + CHARGE_MS + POWER_MS;
    window.clearTimeout(homeTimer);
    window.clearTimeout(moodTimer);
    delete head.dataset.dare;
    delete head.dataset.mood;
    busy = true;
    show(0);
    head.dataset.powered = "charging";
    say("Oh, it's like that?", CHARGE_MS);
    if (!aura) {
      aura = document.createElement("span");
      aura.className = "head-aura";
      aura.innerHTML = AURA_SVG;
      card.append(aura);
    }
    aura.style.left = `${head.offsetLeft - 32}px`;
    aura.style.top = `${head.offsetTop - 74}px`;
    aura.style.translate = `${x}px 0`;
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
    window.clearTimeout(powerTimer);
    powerTimer = window.setTimeout(() => {
      head.dataset.powered = "on";
      aura?.animate(
        [
          { opacity: 0, scale: "0.3" },
          { opacity: 1, scale: "1.25", offset: 0.6 },
          { opacity: 1, scale: "1" },
        ],
        { duration: 380, easing: "ease-out" },
      );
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
      powerTimer = window.setTimeout(powerDown, POWER_MS);
    }, CHARGE_MS);
  };

  const dodge = (event: PointerEvent) => {
    if (reducedMotion.matches || event.button > 0) return;
    if (powered()) return powerDodge();
    // Not on the very first hit: the dare gets to play out first.
    if (dodges !== 0 && Math.random() < POWER_CHANCE) return powerUp();
    if (dodges < 0 || dodges >= TAUNTS.length) return;
    delete head.dataset.dare;
    dodgedAt = performance.now();
    dash(nextSpot());
    say(TAUNTS[dodges] ?? "");
    dodges += 1;
    // Left alone, he wanders back and asks again.
    window.clearTimeout(homeTimer);
    homeTimer = window.setTimeout(() => {
      if (dodges < 0) return;
      dash(0, 600);
      say("Scared?", 2200);
    }, 6000);
  };

  const caught = () => {
    dodges = -1;
    window.clearTimeout(homeTimer);
    try {
      localStorage.setItem(CAUGHT_KEY, "1");
    } catch {
      // He'll just dare them again next time.
    }
    delete head.dataset.dare;
    say("Ow! Fine, you got me.", 2200);
    feel("wince", WINCE, 900, () => {
      settle();
      if (x) dash(0, 700);
    });
  };

  const poke = () => {
    // A touch keeps its click on the head even after he's dashed off.
    if (powered() || performance.now() - dodgedAt < 700) return;
    if (dodges >= 0) return caught();
    const mood = head.dataset.mood;
    if (mood === "annoyed" || mood === "sigh") return;
    const now = performance.now();
    clicks = [...clicks.filter((at) => now - at < CLICK_WINDOW_MS), now];
    if (clicks.length >= ANNOY_AFTER_CLICKS) {
      clicks = [];
      feel("annoyed", ANNOYED, ANNOYED_MS, coolDown);
    } else if (clicks.length >= TEARY_AFTER_CLICKS) {
      feel("teary", TEARY, TEARY_MS, settle);
    } else {
      feel("wince", WINCE, WINCE_MS, settle);
    }
  };

  document.addEventListener(
    "pointermove",
    (event) => {
      if (still || event.pointerType !== "mouse" || reducedMotion.matches) return;
      // Powered up, he doesn't wait to be hit: the cursor gets near, he's gone.
      if (powered()) {
        const rect = head.getBoundingClientRect();
        const near = Math.hypot(
          event.clientX - (rect.left + rect.width / 2),
          event.clientY - (rect.top + rect.height / 2),
        );
        if (near < rect.width * 0.75 && performance.now() - dodgedAt > 220) powerDodge();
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
      if (played && mood !== "annoyed" && mood !== "sigh")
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
    window.clearTimeout(powerTimer);
    seen.disconnect();
  });

  // Dare them once the homepage intro has handed the head over.
  const invite = () => {
    if (signal.aborted || dodges !== 0) return;
    if (document.documentElement.dataset.intro) return void window.setTimeout(invite, 300);
    window.setTimeout(() => {
      if (signal.aborted || dodges !== 0) return;
      head.dataset.dare = "";
      say("Hit me.", 0);
    }, 900);
  };

  // Show the head once the sheet has decoded, so it never appears half-loaded.
  const sheet = new Image();
  sheet.src = "/owen-head-sprite.webp";
  void sheet.decode().then(() => {
    if (signal.aborted) return;
    head.dataset.ready = "true";
    idle();
    if (dodges === 0) invite();
  });
}
