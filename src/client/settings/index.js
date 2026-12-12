/** Theme settings page: background and interface-style modules sharing one saved draft. */
import React from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import catalog from '../../../resources/backgrounds.json' with { type: 'json' }
import styles from '../../../resources/styles.json' with { type: 'json' }
import { BackgroundModule, backgroundStrings } from '../background/index.js'
import { createBackgroundEditor } from '../background/editor.js'
import { createBackgroundRenderer } from '../background/renderer.js'
import { StyleModule, styleStrings, createStyleController } from '../style/index.js'

const NS = 'settings.lunaTheme'
const h = React.createElement
const pageStrings = {
  zh: {
    nav: '主题设置', title: '主题设置', description: '调整露娜主题的背景画面与界面风格。',
    save: '保存', restore: '恢复默认', unsaved: '尚未保存', saving: '正在保存…', saved: '设置已保存',
    loading: '正在读取主题设置…', unavailable: '主题设置暂不可用，请重新连接 DSH', locked: '当前设置为只读',
    saveError: '设置未保存，请重试', saveUnconfirmed: '未能确认保存结果，请重试',
  },
  en: {
    nav: 'Theme', title: 'Theme', description: 'Adjust Luna’s background scene and interface style.',
    save: 'Save', restore: 'Restore defaults', unsaved: 'Unsaved changes', saving: 'Saving…', saved: 'Settings saved',
    loading: 'Loading theme settings…', unavailable: 'Theme settings are unavailable. Reconnect to DSH.', locked: 'These settings are read-only.',
    saveError: 'Settings could not be saved. Try again.', saveUnconfirmed: 'The save could not be confirmed. Try again.',
  },
}
const dictionaries = Object.fromEntries(['zh', 'en'].map(locale =>
  [locale, { ...pageStrings[locale], ...backgroundStrings[locale], ...styleStrings[locale] }]))

/** Localized page; unmounting discards edits that were never saved. */
function ThemeSection({ t, useTheme, edit, editInterval, save, restore, discard, retryMedia, refracts }) {
  const state = useTheme(snapshot => snapshot)
  const disabled = state.status !== 'ready' || !state.writable || state.saving
  React.useEffect(() => () => { discard() }, [discard])
  return h('section', { className: 'luna-bg-settings', 'data-luna-theme-settings': '' },
    h('h2', null, t('title')), h('p', { className: 'luna-bg-description' }, t('description')),
    h(BackgroundModule, { t, state, disabled, edit, editInterval, retryMedia }),
    h(StyleModule, { t, state, disabled, edit, refracts }),
    h('div', { className: 'luna-bg-footer' },
      h(Button, { size: 'sm', variant: 'primary', disabled: disabled || !state.dirty, onClick: () => { void save() } }, t('save')),
      h(Button, { size: 'sm', variant: 'outline', disabled, onClick: restore }, t('restore')),
      h('span', { className: 'luna-bg-hint', role: 'status', 'aria-live': 'polite' },
        t(state.status === 'loading' ? 'loading' : state.status === 'unavailable' ? 'unavailable' : !state.writable ? 'locked' :
          state.saveError ?? (state.saving ? 'saving' : state.dirty ? 'unsaved' : 'saved')))))
}

/**
 * Bind background playback and interface style to DSH settings without applying drafts.
 * @param ctx Client plugin context owning registrations and cleanup.
 * @param onStyle Receives the accepted style id, so the token layer can restack.
 */
export function installThemeSettings(ctx, onStyle) {
  const renderer = createBackgroundRenderer(catalog, patch => editor.mediaState(patch))
  const style = createStyleController(onStyle)
  const editor = createBackgroundEditor(catalog, (values, ready) => {
    renderer.apply(values, ready)
    style.apply(values)
  }, styles.defaults)
  ctx.effect(() => renderer.mount())
  ctx.effect(() => style.mount())
  ctx.effect(() => () => editor.dispose())
  ctx.inject(['slots', 'locale', 'configForms'], child => {
    child.effect(() => editor.bind(child.configForms.get('dsh-luna-theme')))
    child.effect(() => child.locale.register(NS, dictionaries))
    const t = child.locale.bind(NS)
    child.slots.inject('settings.section', () => child.slots.register({
      name: 'settings.section', id: 'luna-theme', order: 15, label: () => t('nav'), locale: NS,
      inject: () => ({ hooks: { theme: editor.store }, ...editor.actions, retryMedia: () => renderer.retry(), refracts: style.refracts }),
    }, ThemeSection))
  })
}
