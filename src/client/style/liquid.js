/** Edge-refraction SVG filters for the liquid-glass style. */

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Filter shared by surfaces without a fitted map; sized by each element's own box. */
export const GENERIC_FILTER_ID = 'luna-liquid-generic'

/**
 * Large surfaces receive a displacement map fitted to their own size and corner radius,
 * so the refracting bezel keeps one physical width however wide or tall the panel is.
 * Menus and the settings preview use the shared bounding-box map.
 */
const SIDEBAR = "[class*='_sidebarCol']"
const FITTED_SURFACES = `${SIDEBAR}, [data-composer-card]`

/** Fitted maps are computed at this fraction of the element size; the map is a smooth gradient. */
const MAP_RESOLUTION = 0.5

/** Retained fitted filters; resizing through many sizes recycles the least recent ones. */
const FITTED_LIMIT = 6

/** Peak edge shift in pixels per pixel of bezel, at full strength. */
const BEND = 1.6

/**
 * Whether this engine applies SVG filter references in backdrop-filter. Only Chromium does;
 * Firefox parses the value but paints nothing, and WebKit rejects it.
 * @returns True when refraction can be rendered.
 */
export function supportsRefraction() {
  if (typeof CSS === 'undefined' || !CSS.supports('backdrop-filter', 'url(#a)')) return false
  const brands = navigator.userAgentData?.brands
  if (Array.isArray(brands)) return brands.some(item => /Chromium/.test(item.brand))
  return /\bChrome\//.test(navigator.userAgent) && !/\bFirefox\//.test(navigator.userAgent)
}

/**
 * Encode a displacement map for a rounded rectangle. Inside a bezel along the edge,
 * red and green push sampling toward the centre, strongest at the rim and fading
 * smoothly to none, which reads as the curved edge of a thick convex pane; the flat
 * interior stays neutral (128, 128).
 * @param width Map width in pixels.
 * @param height Map height in pixels.
 * @param radius Corner radius in map pixels.
 * @param bezel Bezel width in map pixels.
 * @param sides Edges that refract; omitted means the whole rounded outline. With sides,
 * corners are square and only distance to the listed straight edges counts.
 * @returns A PNG data URL. Blue stays neutral so a pass can select it to leave one axis still.
 */
export function displacementMap(width, height, radius, bezel, sides) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  const image = context.createImageData(width, height)
  const r = Math.min(radius, width / 2, height / 2)
  const halfWidth = width / 2
  const halfHeight = height / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfWidth
      const py = y + 0.5 - halfHeight
      const index = (y * width + x) * 4
      image.data[index + 2] = 128
      image.data[index + 3] = 255
      if (sides !== undefined) {
        const edges = { left: [x + 0.5, 1, 0], right: [width - x - 0.5, -1, 0], top: [y + 0.5, 0, 1], bottom: [height - y - 0.5, 0, -1] }
        let nearest = null
        for (const side of sides) if (nearest === null || edges[side][0] < nearest[0]) nearest = edges[side]
        const rim = nearest !== null && nearest[0] < bezel ? 1 - nearest[0] / bezel : 0
        const strength = rim * rim * (3 - 2 * rim)
        image.data[index] = Math.round(128 + (nearest?.[1] ?? 0) * strength * 127)
        image.data[index + 1] = Math.round(128 + (nearest?.[2] ?? 0) * strength * 127)
        continue
      }
      const qx = Math.abs(px) - (halfWidth - r)
      const qy = Math.abs(py) - (halfHeight - r)
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      // Distance inward from the rounded edge.
      const depth = r - Math.hypot(ox, oy) - Math.min(Math.max(qx, qy), 0)
      let dx = 0
      let dy = 0
      if (depth > 0 && depth < bezel) {
        let nx
        let ny
        if (qx > 0 && qy > 0) {
          const length = Math.hypot(ox, oy) || 1
          nx = ox / length
          ny = oy / length
        } else if (qx > qy) { nx = 1; ny = 0 } else { nx = 0; ny = 1 }
        const rim = 1 - depth / bezel
        const strength = rim * rim * (3 - 2 * rim)
        dx = -Math.sign(px || 1) * nx * strength
        dy = -Math.sign(py || 1) * ny * strength
      }
      image.data[index] = Math.round(128 + dx * 127)
      image.data[index + 1] = Math.round(128 + dy * 127)
    }
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}

/**
 * Filter primitives in bounding-box units, which scale horizontal shifts by the width and
 * vertical shifts by the height. With `axes`, each axis gets its own pass and its own scale
 * so both keep the map's full 8-bit range; the other axis reads the neutral blue channel.
 * All colour channels move together: splitting them smears text into coloured copies.
 * @param href Displacement map URL covering the whole box.
 * @param axes Axes to displace; omitted means one pass shared by both axes.
 * @returns SVG markup for the filter body.
 */
function refractionPrimitives(href, axes) {
  const map = `<feImage href="${href}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>`
  if (axes === undefined) return `${map}<feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" data-axis="both"/>`
  return map + axes.map((axis, index) =>
    `<feDisplacementMap in="${index === 0 ? 'SourceGraphic' : 'pass0'}" in2="map" scale="0" ` +
    `xChannelSelector="${axis === 'x' ? 'R' : 'B'}" yChannelSelector="${axis === 'y' ? 'G' : 'B'}" data-axis="${axis}" result="pass${index}"/>`).join('')
}

/**
 * Own the filter definitions and keep fitted filters attached to the surfaces they serve.
 * Elements receive only the inline custom property `--luna-liquid-filter`; the stylesheet
 * decides whether to use it, so a React re-render that drops it just falls back to the
 * shared filter.
 * @returns Start, strength update, and stop actions.
 */
export function createLiquidRefraction() {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('data-luna-liquid-defs', '')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none'
  const defs = document.createElementNS(SVG_NS, 'defs')
  svg.append(defs)
  /** @type {Map<string, { filter: SVGFilterElement, bezel: number, width: number, height: number, used: number }>} */
  const fitted = new Map()
  const attached = new Map()
  let strength = 0.6
  let running = false
  let tick = 0
  let timer = null
  let genericFilter = null

  // A full-range channel shifts by scale x box size / 2, so scale = 2 x pixels / size.
  const rescale = (filter, entry) => {
    for (const node of filter.querySelectorAll('feDisplacementMap')) {
      const axis = node.dataset.axis
      const scale = entry === null ? 0.1 * strength : 2 * entry.bezel * BEND * strength / (axis === 'x' ? entry.width : entry.height)
      node.setAttribute('scale', String(scale))
    }
  }

  const ensureGeneric = () => {
    if (genericFilter !== null) return
    const size = 256
    genericFilter = document.createElementNS(SVG_NS, 'filter')
    genericFilter.id = GENERIC_FILTER_ID
    for (const [key, value] of Object.entries({ x: '0', y: '0', width: '1', height: '1', primitiveUnits: 'objectBoundingBox', 'color-interpolation-filters': 'sRGB' })) genericFilter.setAttribute(key, value)
    genericFilter.innerHTML = refractionPrimitives(displacementMap(size, size, 44, 52))
    rescale(genericFilter, null)
    defs.append(genericFilter)
  }

  const fittedFor = (width, height, radius, sidebar) => {
    const bezel = Math.round(Math.max(12, Math.min(34, Math.min(width, height) * 0.2)))
    // The sidebar bends only its right edge. Every scanline is identical.
    const key = sidebar ? `side${width}b${bezel}` : `${width}x${height}r${radius}b${bezel}`
    let entry = fitted.get(key)
    if (entry === undefined) {
      const mapWidth = Math.max(8, Math.ceil(width * MAP_RESOLUTION))
      const mapHeight = sidebar ? 1 : Math.max(8, Math.ceil(height * MAP_RESOLUTION))
      const filter = document.createElementNS(SVG_NS, 'filter')
      filter.id = `luna-liquid-${key}`
      // userSpaceOnUse would be simpler, but Chromium resolves it against the nearest
      // composited layer rather than the element, so maps under a `will-change` ancestor
      // land offset from the surface. Bounding-box units always follow the element.
      for (const [name, value] of Object.entries({ x: '0', y: '0', width: '1', height: '1', primitiveUnits: 'objectBoundingBox', 'color-interpolation-filters': 'sRGB' })) filter.setAttribute(name, value)
      const map = displacementMap(mapWidth, mapHeight, radius * MAP_RESOLUTION, bezel * MAP_RESOLUTION, sidebar ? ['right'] : undefined)
      filter.innerHTML = refractionPrimitives(map, sidebar ? ['x'] : ['x', 'y'])
      entry = { filter, bezel, width, height, used: 0 }
      rescale(filter, entry)
      defs.append(filter)
      fitted.set(key, entry)
    }
    entry.used = tick
    return entry.filter.id
  }

  const sync = () => {
    timer = null
    if (!running) return
    tick += 1
    const sizes = []
    for (const element of attached.keys()) {
      const box = element.getBoundingClientRect()
      const sidebar = element.matches(SIDEBAR)
      const radius = sidebar ? 0 : Math.round(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0)
      sizes.push({ element, width: Math.round(box.width), height: Math.round(box.height), radius, sidebar })
    }
    for (const { element, width, height, radius, sidebar } of sizes) {
      if (width < 24 || height < 24) {
        element.style.removeProperty('--luna-liquid-filter')
        attached.set(element, null)
        continue
      }
      const id = fittedFor(width, height, radius, sidebar)
      if (element.style.getPropertyValue('--luna-liquid-filter') !== `url(#${id})`) {
        element.style.setProperty('--luna-liquid-filter', `url(#${id})`)
      }
      attached.set(element, id)
    }
    const inUse = new Set(attached.values())
    const stale = [...fitted.entries()].filter(([, entry]) => !inUse.has(entry.filter.id)).sort((a, b) => a[1].used - b[1].used)
    for (const [key, entry] of stale.slice(0, Math.max(0, fitted.size - FITTED_LIMIT))) { entry.filter.remove(); fitted.delete(key) }
  }
  const schedule = () => {
    if (!running) return
    clearTimeout(timer)
    timer = setTimeout(sync, 120)
  }
  const resize = new ResizeObserver(schedule)
  const track = element => {
    if (attached.has(element) || !element.isConnected) return
    attached.set(element, null)
    resize.observe(element, { box: 'border-box' })
  }
  // A newly observed box gets its first resize notification on layout. Changes
  // inside existing chat rows need neither a document scan nor a geometry read.
  const mutations = new MutationObserver(records => {
    for (const element of attached.keys()) {
      if (element.isConnected) continue
      resize.unobserve(element)
      element.style.removeProperty('--luna-liquid-filter')
      attached.delete(element)
    }
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue
      if (node.matches(FITTED_SURFACES)) track(node)
      if (node.childElementCount) for (const child of node.querySelectorAll(FITTED_SURFACES)) track(child)
    }
  })

  return {
    /** Install the shared definition; style previews use it before liquid glass is saved. */
    install() {
      ensureGeneric()
      if (!svg.isConnected) document.body.append(svg)
    },
    /** Begin fitting filters to the large surfaces. */
    start() {
      if (running) return
      running = true
      this.install()
      mutations.observe(document.body, { childList: true, subtree: true })
      for (const element of document.querySelectorAll(FITTED_SURFACES)) track(element)
      sync()
    },
    /** @param percent Refraction strength from 0 to 100. */
    setStrength(percent) {
      const next = Math.max(0, Math.min(100, Number(percent) || 0)) / 100
      if (next === strength) return
      strength = next
      if (genericFilter !== null) rescale(genericFilter, null)
      for (const entry of fitted.values()) rescale(entry.filter, entry)
    },
    /** Detach every surface and release the fitted filters; the shared one stays installed. */
    stop() {
      if (!running) return
      running = false
      mutations.disconnect()
      resize.disconnect()
      clearTimeout(timer)
      timer = null
      for (const element of attached.keys()) element.style.removeProperty('--luna-liquid-filter')
      attached.clear()
      for (const entry of fitted.values()) entry.filter.remove()
      fitted.clear()
    },
    /** Stop tracking and remove every definition. */
    uninstall() {
      this.stop()
      svg.remove()
    },
  }
}
