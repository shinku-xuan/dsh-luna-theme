/** Background module of the theme settings page: playback, picture and mask controls. */
import React from 'react'
import { Button, Switch, Menu, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import catalog from '../../../resources/backgrounds.json' with { type: 'json' }
import { orderedBackgrounds } from './playback.js'

const backgrounds = orderedBackgrounds(catalog.backgrounds)
const h = React.createElement

/** Background module strings, merged into the theme settings dictionary. */
export const backgroundStrings = {
  zh: {
    backgroundTitle: '背景设置', backgroundDescription: '调整露娜背景的动效和显示效果。',
    animated: '启用动态背景', mode: '播放方式', rotate: '按顺序播放', fixed: '固定背景', choose: '选择背景',
    interval: '轮换间隔', seconds: '秒', intervalHint: '默认 30 秒，最少 12 秒。', intervalError: '请输入不小于 12 的整数秒数',
    mask: '遮罩比例', maskHint: '提高比例可减弱背景干扰，遮罩颜色随明暗主题变化。',
    blur: '模糊度', blurHint: '只模糊背景画面，不影响文字和控件。',
    transparency: '背景透明度', transparencyHint: '0% 为完全显示，100% 为完全透明。',
    videoError: '动画暂时无法播放，已使用静态画面', posterError: '背景加载失败，暂时保留已有画面',
    reduced: '系统已开启减少动态效果，当前显示静态画面。', retry: '重试',
  },
  en: {
    backgroundTitle: 'Background', backgroundDescription: 'Adjust Luna’s animation and background appearance.',
    animated: 'Animated background', mode: 'Playback mode', rotate: 'Play in order', fixed: 'Fixed background', choose: 'Choose background',
    interval: 'Rotation interval', seconds: 'seconds', intervalHint: 'Default: 30 seconds; minimum: 12 seconds.', intervalError: 'Enter a whole number of at least 12 seconds.',
    mask: 'Mask strength', maskHint: 'Increase to soften the background. The mask follows the light or dark theme.',
    blur: 'Blur', blurHint: 'Blur the background image while keeping text and controls sharp.',
    transparency: 'Background transparency', transparencyHint: '0% shows the full image; 100% makes it transparent.',
    videoError: 'Animation is unavailable. Showing the still image.', posterError: 'The background could not load. Keeping the previous image.',
    reduced: 'Your system prefers reduced motion. Showing the still image.', retry: 'Retry',
  },
}
for (const locale of ['zh', 'en']) for (const item of backgrounds) backgroundStrings[locale][`background.${item.id}`] = item.name[locale]

/** Shared themed menu with normal outside-click, keyboard and portal handling. */
function PlaybackMode({ t, value, disabled, edit }) {
  const [open, setOpen] = React.useState(false)
  return h(Menu, {
    open, portal: true, autoFocus: true, selectedId: value, selection: 'fill',
    className: 'luna-bg-mode-control', listClassName: 'luna-bg-mode-menu', onClose: () => setOpen(false),
    items: [{ id: 'rotate', label: t('rotate') }, { id: 'fixed', label: t('fixed') }],
    onSelect: mode => { edit('backgroundMode', mode); setOpen(false) },
    anchor: h(Button, { variant: 'outline', className: 'luna-bg-mode-trigger', disabled,
      'aria-label': t('mode'), 'aria-haspopup': 'menu', 'aria-expanded': open, onClick: () => setOpen(!open) },
      h('span', null, t(value)), h(IconChevronDownOutlineRegular, { size: 14 })),
  })
}

/** Background controls bound to the shared theme draft. */
export function BackgroundModule({ t, state, disabled, edit, editInterval, retryMedia }) {
  const row = field => {
    const spec = catalog.controls[field]
    const id = `luna-background-${field}`
    return h('div', { className: 'luna-bg-row', key: field },
      h('div', { className: 'luna-bg-label' }, h('label', { htmlFor: id }, t(field)), h('output', { htmlFor: id }, `${state.values[field]}${spec.unit}`)),
      h('input', { id, type: 'range', min: spec.min, max: spec.max, step: spec.step, value: state.values[field], disabled,
        style: { '--luna-range': `${(state.values[field] - spec.min) / (spec.max - spec.min) * 100}%` },
        'aria-describedby': `${id}-hint`, 'aria-valuetext': `${state.values[field]}${spec.unit}`,
        onChange: event => edit(field, Number(event.target.value)) }),
      h('p', { id: `${id}-hint`, className: 'luna-bg-hint' }, t(`${field}Hint`)))
  }
  return h('section', { className: 'luna-theme-module', 'aria-labelledby': 'luna-theme-background-title', 'data-luna-background-settings': '' },
    h('h3', { id: 'luna-theme-background-title' }, t('backgroundTitle')),
    h('p', { className: 'luna-bg-hint' }, t('backgroundDescription')),
    h('div', { className: 'luna-bg-toggle' }, h('div', { className: 'luna-bg-label' }, t('animated')),
      h(Switch, { checked: state.values.animated, disabled, label: t('animated'), onChange: value => edit('animated', value) })),
    h('div', { className: 'luna-bg-row' }, h('div', { className: 'luna-bg-label' }, t('mode')),
      h(PlaybackMode, { t, value: state.values.backgroundMode, disabled, edit })),
    state.values.backgroundMode === 'fixed' ? h('div', { className: 'luna-bg-thumbnails', role: 'radiogroup', 'aria-label': t('choose') },
      ...backgrounds.map(item => h('label', { className: 'luna-bg-thumbnail', key: item.id },
        h('input', { type: 'radio', name: 'luna-background-choice', value: item.id, disabled,
          checked: state.values.backgroundId === item.id, 'aria-label': t(`background.${item.id}`), onChange: () => edit('backgroundId', item.id) }),
        h('img', { src: new URL(`dsh-luna/backgrounds/${item.id}.png?v=${item.revision}`, document.baseURI).href,
          alt: '', loading: 'lazy', decoding: 'async', draggable: false })))) : null,
    h('div', { className: 'luna-bg-row' }, h('label', { htmlFor: 'luna-background-interval', className: 'luna-bg-label' }, t('interval')),
      h('div', { className: 'luna-bg-number-row' }, h('input', { id: 'luna-background-interval', type: 'number', min: catalog.rotation.minimumSeconds,
        step: 1, inputMode: 'numeric', value: state.intervalText, disabled, 'aria-invalid': state.intervalInvalid,
        'aria-describedby': 'luna-background-interval-hint', onChange: event => editInterval(event.target.value) }), h('span', { className: 'luna-bg-hint' }, t('seconds'))),
      h('p', { id: 'luna-background-interval-hint', className: 'luna-bg-hint', role: state.intervalInvalid ? 'alert' : undefined },
        t(state.intervalInvalid ? 'intervalError' : 'intervalHint'))),
    ...Object.keys(catalog.controls).map(row),
    state.reduced && state.values.animated ? h('p', { className: 'luna-bg-hint' }, t('reduced')) : null,
    state.mediaError ? h('div', { className: 'luna-bg-notice', role: 'status' }, h('span', null, t(state.mediaError)),
      h(Button, { size: 'sm', variant: 'outline', onClick: retryMedia }, t('retry'))) : null)
}
