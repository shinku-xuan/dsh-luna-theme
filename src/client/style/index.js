/** Interface style: classic, frosted glass or liquid glass, applied from saved preferences only. */
import React from 'react'
import styles from '../../../resources/styles.json' with { type: 'json' }
import { createLiquidRefraction, supportsRefraction } from './liquid.js'

const h = React.createElement

/** Style module strings, merged into the theme settings dictionary. */
export const styleStrings = {
  zh: {
    styleTitle: '风格设置', styleDescription: '选择界面面板的材质。保存后应用到侧栏、输入框、菜单、代码块和设置面板。',
    styleChoose: '界面风格',
    frostBlur: '模糊强度', frostBlurHint: '数值越大，面板背后的画面越朦胧。',
    liquidRefraction: '折射强度', liquidRefractionHint: '控制玻璃边缘对背景光线的弯折程度，0% 只保留边缘厚度。',
    refractionUnsupported: '当前浏览器不支持背景折射，液态玻璃只显示透明面板与边缘厚度。Chrome、Edge 与 DSH 桌面端可显示完整效果。',
    reducedTransparency: '系统已开启减少透明度，玻璃面板会适当加深底色以保证文字清晰。',
  },
  en: {
    styleTitle: 'Interface style', styleDescription: 'Choose the panel material. Saved changes apply to the sidebar, composer, menus, code blocks and settings.',
    styleChoose: 'Interface style',
    frostBlur: 'Blur strength', frostBlurHint: 'Higher values soften the scene behind each panel.',
    liquidRefraction: 'Refraction strength', liquidRefractionHint: 'How strongly glass edges bend the light behind them; 0% keeps only the edge thickness.',
    refractionUnsupported: 'This browser cannot refract the background, so liquid glass shows clear panels with thick edges only. Chrome, Edge and the DSH desktop app show the full effect.',
    reducedTransparency: 'Your system prefers reduced transparency, so glass panels use a denser tint to keep text legible.',
  },
}
for (const locale of ['zh', 'en']) {
  for (const item of styles.styles) {
    styleStrings[locale][`style.${item.id}`] = item.name[locale]
    styleStrings[locale][`style.${item.id}.description`] = item.description[locale]
  }
}

/**
 * Apply accepted style preferences to the document and the token layer.
 * @param onStyle Receives the style id whenever it changes, to restack theme tokens.
 * @returns Apply and mount actions.
 */
export function createStyleController(onStyle) {
  const refraction = createLiquidRefraction()
  const refracts = supportsRefraction()
  let active = false
  let current = null
  let values = { ...styles.defaults }
  const render = () => {
    if (!active) return
    const body = document.body
    const style = styles.styles.some(item => item.id === values.uiStyle) ? values.uiStyle : styles.defaults.uiStyle
    body.setAttribute('data-luna-style', style)
    body.style.setProperty('--luna-frost-blur', `${values.frostBlur}px`)
    body.style.setProperty('--luna-liquid-strength', String(values.liquidRefraction / 100))
    if (style === 'liquid' && refracts && values.liquidRefraction > 0) {
      body.setAttribute('data-luna-refraction', '')
      refraction.setStrength(values.liquidRefraction)
      refraction.start()
    } else {
      body.removeAttribute('data-luna-refraction')
      refraction.stop()
    }
    if (style !== current) { current = style; onStyle(style) }
  }
  return {
    refracts,
    /** @param preferences Accepted Host values; drafts never reach this. */
    apply(preferences) {
      values = { ...styles.defaults, ...preferences }
      render()
    },
    /** @returns Cleanup restoring the classic document state. */
    mount() {
      active = true
      if (refracts) {
        refraction.install()
        document.body.setAttribute('data-luna-refraction-capable', '')
      }
      render()
      return () => {
        active = false
        refraction.uninstall()
        const body = document.body
        body.removeAttribute('data-luna-style')
        body.removeAttribute('data-luna-refraction')
        body.removeAttribute('data-luna-refraction-capable')
        body.style.removeProperty('--luna-frost-blur')
        body.style.removeProperty('--luna-liquid-strength')
      }
    },
  }
}

/** One selectable style card with a small material preview. */
function StyleCard({ t, item, checked, disabled, edit }) {
  return h('label', { className: 'luna-style-card', 'data-style-option': item.id },
    h('input', { type: 'radio', name: 'luna-ui-style', value: item.id, checked, disabled,
      'aria-describedby': `luna-style-${item.id}-description`, onChange: () => edit('uiStyle', item.id) }),
    h('span', { className: 'luna-style-preview', 'aria-hidden': 'true' },
      h('span', { className: 'luna-style-preview-orb' }), h('span', { className: 'luna-style-preview-pane' })),
    h('span', { className: 'luna-style-name' }, t(`style.${item.id}`)),
    h('span', { id: `luna-style-${item.id}-description`, className: 'luna-style-text' }, t(`style.${item.id}.description`)))
}

/**
 * Style picker plus the strength control of the selected glass style.
 * Edits go to the shared theme draft and apply only after saving.
 */
export function StyleModule({ t, state, disabled, edit, refracts }) {
  const selected = state.values.uiStyle
  const reducedTransparency = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches
  const control = Object.entries(styles.controls).find(([, spec]) => spec.style === selected)
  const slider = ([field, spec]) => {
    const id = `luna-style-${field}`
    return h('div', { className: 'luna-bg-row', key: field },
      h('div', { className: 'luna-bg-label' }, h('label', { htmlFor: id }, t(field)), h('output', { htmlFor: id }, `${state.values[field]}${spec.unit}`)),
      h('input', { id, type: 'range', min: spec.min, max: spec.max, step: spec.step, value: state.values[field], disabled,
        style: { '--luna-range': `${(state.values[field] - spec.min) / (spec.max - spec.min) * 100}%` },
        'aria-describedby': `${id}-hint`, 'aria-valuetext': `${state.values[field]}${spec.unit}`,
        onChange: event => edit(field, Number(event.target.value)) }),
      h('p', { id: `${id}-hint`, className: 'luna-bg-hint' }, t(`${field}Hint`)))
  }
  return h('section', { className: 'luna-theme-module', 'aria-labelledby': 'luna-theme-style-title' },
    h('h3', { id: 'luna-theme-style-title' }, t('styleTitle')),
    h('p', { className: 'luna-bg-hint' }, t('styleDescription')),
    h('div', { className: 'luna-style-cards', role: 'radiogroup', 'aria-label': t('styleChoose') },
      ...styles.styles.map(item => h(StyleCard, { key: item.id, t, item, checked: selected === item.id, disabled, edit }))),
    control ? slider(control) : null,
    selected === 'liquid' && !refracts ? h('p', { className: 'luna-bg-hint', role: 'note' }, t('refractionUnsupported')) : null,
    selected !== 'classic' && reducedTransparency ? h('p', { className: 'luna-bg-hint', role: 'note' }, t('reducedTransparency')) : null)
}
