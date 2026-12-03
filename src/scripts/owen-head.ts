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
 * The fourth lands.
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
  if (dare && bubble && !reducedMotion.matches) {
    try {
      if (!localStorage.getItem(CAUGHT_KEY)) dodges = 0;
    } catch {
      dodges = 0;
    }
  }

  // Speak from his left unless the bubble would run off the screen there;
  // if neither side has room, take the roomier one and wrap.
  const say = (text: string, ms = 1600) => {
    if (!bubble) return;
    bubble.textContent = text;
    bubble.style.maxWidth = "";
    const card = (head.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const left = (card?.left ?? 0) + head.offsetLeft + x;
    const roomLeft = left - 20;
    const roomRight = innerWidth - left - head.offsetWidth - 20;
    const right = bubble.offsetWidth > roomLeft && roomRight > roomLeft;
    head.toggleAttribute("data-bubble-right", right);
    bubble.style.maxWidth = `${Math.max(80, right ? roomRight : roomLeft)}px`;
    bubble.dataset.show = "";
    window.clearTimeout(sayTimer);
    if (ms) sayTimer = window.setTimeout(() => delete bubble.dataset.show, ms);
  };

  // A cartoon puff of smoke where he was standing.
  const puff = (at: number, away: number) => {
    const card = head.offsetParent;
    if (!card) return;
    const cx = head.offsetLeft + at + head.offsetWidth / 2;
    const cy = head.offsetTop + head.offsetHeight * 0.8;
    for (let index = 0; index < 7; index += 1) {
      const cloud = document.createElement("span");
      cloud.className = "head-puff";
      const size = 18 + Math.random() * 18;
      cloud.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px`;
      card.append(cloud);
      const angle = Math.PI + (index / 6) * Math.PI + (Math.random() - 0.5) * 0.4;
      const reach = 26 + Math.random() * 22;
      const dx = Math.cos(angle) * reach + away * 14;
      const dy = Math.sin(angle) * reach * 0.7;
      cloud
        .animate(
          [
            { opacity: 0.85, transform: "translate(0, 0) scale(0.3)" },
            { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(1.3)` },
          ],
          { duration: 520 + Math.random() * 200, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
        )
        .finished.then(
          () => cloud.remove(),
          () => cloud.remove(),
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
    puff(from, -lean);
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

  const dodge = (event: PointerEvent) => {
    if (dodges < 0 || dodges >= TAUNTS.length || event.button > 0) return;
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
    if (performance.now() - dodgedAt < 700) return;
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
      if (still || event.pointerType !== "mouse" || busy || reducedMotion.matches) return;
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
