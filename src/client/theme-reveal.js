/**
 * Light/dark switch animation: the new scheme spreads as a circle from the centre of the
 * appearance button that was pressed.
 *
 * The platform switches the scheme inside its own click handler and toggles
 * `body[data-ds-dark-theme]` once the preference is published, so the plugin cannot wrap
 * that update directly. Instead it takes the click in the capture phase, starts a view
 * transition, replays the click inside it, and lets the transition capture the new state
 * as soon as the attribute flips. Clicks that would not change the resolved scheme pass
 * through untouched.
 */

const DARK_ATTRIBUTE = 'data-ds-dark-theme'
const REVEAL_ATTRIBUTE = 'data-luna-theme-reveal'

/** Appearance cubes render light, dark, system in this order. */
const CUBE_SELECTOR = "button[class*='_themeCube']"

/** Longest wait for the scheme attribute before the transition captures anyway. */
const SETTLE_TIMEOUT_MS = 1000

/** Same curve and length as the chat mode's reveal. */
const REVEAL_DURATION_MS = 560
const REVEAL_EASING = 'ease-in-out'

/** View-transition rules, active only while this module runs a reveal. */
export const themeRevealCss = `
html[${REVEAL_ATTRIBUTE}]::view-transition-old(root),
html[${REVEAL_ATTRIBUTE}]::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}
html[${REVEAL_ATTRIBUTE}]::view-transition-old(root) { z-index: 0; }
html[${REVEAL_ATTRIBUTE}]::view-transition-new(root) { z-index: 1; }
`

/**
 * Resolved scheme a cube would produce.
 * @param cube The pressed appearance button.
 * @returns True for dark, false for light, null when the cube is not recognised.
 */
function targetDark(cube) {
  const cubes = [...(cube.parentElement?.querySelectorAll(CUBE_SELECTOR) ?? [])]
  const index = cubes.indexOf(cube)
  if (cubes.length !== 3 || index < 0) return null
  if (index === 2) return matchMedia('(prefers-color-scheme: dark)').matches
  return index === 1
}

/**
 * Centre of the reveal: the middle of the pressed button, so mouse, touch and keyboard all
 * spread from the same place.
 * @param cube The pressed appearance button.
 * @returns Viewport coordinates.
 */
function origin(cube) {
  const box = cube.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

/**
 * Clip circles for the reveal, in percentages of the snapshot rather than pixels. The
 * snapshot box is the viewport, but a percentage stays tied to the captured image even where
 * a display scale makes its pixel space differ from the page's.
 * @param x Centre, viewport pixels.
 * @param y Centre, viewport pixels.
 * @returns Start and end clip-path values.
 */
function revealCircles(x, y) {
  const width = innerWidth
  const height = innerHeight
  const fx = Math.min(Math.max(x / width, 0), 1)
  const fy = Math.min(Math.max(y / height, 0), 1)
  // A circle's percentage radius is measured against the box diagonal divided by sqrt 2.
  const reach = Math.hypot(Math.max(fx, 1 - fx) * width, Math.max(fy, 1 - fy) * height)
  const radius = reach / (Math.hypot(width, height) / Math.SQRT2) * 100
  const at = `at ${fx * 100}% ${fy * 100}%`
  return [`circle(0% ${at})`, `circle(${radius}% ${at})`]
}

/**
 * Resolve once the body carries the expected scheme, or after the timeout.
 * @param dark Expected scheme.
 * @returns A promise that never rejects.
 */
function settled(dark) {
  return new Promise(resolve => {
    const body = document.body
    let observer = null
    let timer = 0
    const done = () => { observer?.disconnect(); clearTimeout(timer); resolve() }
    if (body.hasAttribute(DARK_ATTRIBUTE) === dark) { done(); return }
    observer = new MutationObserver(() => { if (body.hasAttribute(DARK_ATTRIBUTE) === dark) done() })
    observer.observe(body, { attributes: true, attributeFilter: [DARK_ATTRIBUTE] })
    timer = setTimeout(done, SETTLE_TIMEOUT_MS)
  })
}

/**
 * Install the click interception.
 * @returns Cleanup that removes the listener; a running reveal finishes on its own.
 */
export function mountThemeReveal() {
  let replaying = false
  let running = false
  const onClick = event => {
    if (replaying || running || event.button !== 0) return
    const cube = event.target instanceof Element ? event.target.closest(CUBE_SELECTOR) : null
    if (cube === null || cube.disabled) return
    if (typeof document.startViewTransition !== 'function') return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const dark = targetDark(cube)
    if (dark === null || document.body.hasAttribute(DARK_ATTRIBUTE) === dark) return

    event.preventDefault()
    event.stopImmediatePropagation()
    const { x, y } = origin(cube)
    const root = document.documentElement
    running = true
    root.setAttribute(REVEAL_ATTRIBUTE, '')
    const transition = document.startViewTransition(() => {
      replaying = true
      try { cube.click() } finally { replaying = false }
      return settled(dark)
    })
    transition.ready.then(() => {
      root.animate(
        { clipPath: revealCircles(x, y) },
        { duration: REVEAL_DURATION_MS, easing: REVEAL_EASING, pseudoElement: '::view-transition-new(root)' },
      )
    }).catch(() => {})
    transition.finished.catch(() => {}).finally(() => {
      running = false
      root.removeAttribute(REVEAL_ATTRIBUTE)
    })
  }
  window.addEventListener('click', onClick, true)
  return () => window.removeEventListener('click', onClick, true)
}
