type HookCallback = (...args: never[]) => unknown

interface ReactRefObject<T> {
  current: T
}

interface ReactElement {
  readonly $$typeof?: symbol
}

type ReactNode = ReactElement | string | number | boolean | null | undefined | readonly ReactNode[]

interface ReactRuntime {
  readonly Fragment: unknown
  createElement(type: unknown, props?: Record<string, unknown> | null, ...children: ReactNode[]): ReactElement
  useCallback<T extends HookCallback>(callback: T, deps: readonly unknown[]): T
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void
  useId(): string
  useMemo<T>(factory: () => T, deps: readonly unknown[]): T
  useRef<T>(initial: T): ReactRefObject<T>
  useState<S>(initial: S | (() => S)): [S, (value: S | ((prev: S) => S)) => void]
}

interface ReactDOMRuntime {
  createPortal(children: ReactNode, container: Element): ReactElement
}

interface ClientRequire {
  (id: 'react'): ReactRuntime
  (id: 'react-dom'): ReactDOMRuntime
}

interface Window {
  __ModuleLoader__: {
    load(registration: { id: string; factory: (require: ClientRequire) => ClientPlugin }): void
  }
}

type Translate = (key: string, params?: Record<string, string>) => string

interface DirectoryFlowOwnerProps {
  readonly open: boolean
  readonly busy: boolean
  readonly onPicked: (path: string) => void
  readonly onCancel: () => void
  readonly onError: (message: string) => void
}

interface GhqDirectoryFlowProps extends DirectoryFlowOwnerProps {
  readonly renderFactorySlot: (
    name: string,
    props: Record<string, unknown>,
    options?: { fallback?: ReactNode },
  ) => ReactNode
  readonly t: Translate
}

interface GhqRepo {
  name: string
  path: string
}

type ListState = 'idle' | 'loading' | 'ready' | 'error'

interface SyntheticKeyboardEvent {
  readonly key: string
  readonly shiftKey: boolean
  readonly isComposing?: boolean
  readonly nativeEvent: { readonly isComposing: boolean }
  preventDefault(): void
}

interface SyntheticMouseEvent {
  readonly target: unknown
  readonly currentTarget: unknown
}

interface SyntheticChangeEvent {
  readonly target: { readonly value: string }
}

interface SyntheticSubmitEvent {
  preventDefault(): void
}

interface LocaleService {
  register(ns: string, dicts: Record<string, Record<string, string>>): () => void
}

interface SlotService {
  inject(hole: string, callback: () => () => void): void
  register(
    options: { name: string; id: string; locale: string; priority: number },
    component: (props: GhqDirectoryFlowProps) => ReactNode,
  ): () => void
}

interface ClientContext {
  effect(callback: () => () => void, label?: string): void
  locale: LocaleService
  slots: SlotService
}

interface ClientPlugin {
  inject: string[]
  apply(ctx: ClientContext): void
}

window.__ModuleLoader__.load({
  id: '@local/dsh-ghq',
  factory(require: ClientRequire) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    const NS = 'dsh-ghq'
    const REPOS_ROUTE = 'dsh-ghq/repos'
    const CLONE_ROUTE = 'dsh-ghq/clone'

    const en: Record<string, string> = {
      'dialog.title': 'ghq repositories',
      'dialog.description': 'Select a repository managed by ghq, or clone a new one.',
      'root.label': 'ghq root: {root}',
      'search.label': 'Search repositories',
      'search.placeholder': 'Search by name or path',
      'list.refresh': 'Refresh',
      'list.loading': 'Loading ghq repositories…',
      'list.empty': 'No repositories found in the ghq root yet.',
      'list.noMatches': 'No repositories match your search.',
      'list.retry': 'Try again',
      'open': 'Open',
      'opening': 'Opening…',
      'cancel': 'Cancel',
      'browse': 'Browse folders…',
      'browse.title': 'Browse folders',
      'browse.back': 'Back to ghq repositories',
      'browse.unavailable': 'Folder browsing is unavailable in this profile.',
      'clone.title': 'Clone a repository',
      'clone.description': 'Enter a repository such as owner/repo or a Git URL. ghq clones it under its root.',
      'clone.label': 'Repository to clone',
      'clone.placeholder': 'owner/repo or https://…',
      'clone.submit': 'Clone with ghq',
      'clone.submitting': 'Cloning…',
      'clone.needsSelection': 'Repository cloned. Select it from the list above.',
      'error.invalid': 'Enter a repository such as owner/repo or a Git URL.',
      'error.cloneInProgress': 'Another repository clone is already running. Wait for it to finish.',
      'error.unavailable': 'ghq could not be found on the Host PATH.',
      'error.timeout': 'ghq did not finish in time.',
      'error.generic': 'Something went wrong.',
      'error.repos': 'Could not load ghq repositories.',
    }

    const ja: Record<string, string> = {
      'dialog.title': 'ghq リポジトリ',
      'dialog.description': 'ghq で管理しているリポジトリを選択するか、新しくクローンします。',
      'root.label': 'ghq ルート: {root}',
      'search.label': 'リポジトリを検索',
      'search.placeholder': '名前またはパスで検索',
      'list.refresh': '再読み込み',
      'list.loading': 'ghq リポジトリを読み込んでいます…',
      'list.empty': 'ghq ルートにリポジトリがまだありません。',
      'list.noMatches': '検索に一致するリポジトリがありません。',
      'list.retry': '再試行',
      'open': '開く',
      'opening': '開いています…',
      'cancel': 'キャンセル',
      'browse': 'フォルダーを参照…',
      'browse.title': 'フォルダーを参照',
      'browse.back': 'ghq リポジトリに戻る',
      'browse.unavailable': 'このプロフィールではフォルダー参照を利用できません。',
      'clone.title': 'リポジトリをクローン',
      'clone.description': 'owner/repo や Git URL を入力してください。ghq がルート配下にクローンします。',
      'clone.label': 'クローンするリポジトリ',
      'clone.placeholder': 'owner/repo または https://…',
      'clone.submit': 'ghq でクローン',
      'clone.submitting': 'クローンしています…',
      'clone.needsSelection': 'クローンしました。上の一覧からリポジトリを選択してください。',
      'error.invalid': 'owner/repo または Git URL を入力してください。',
      'error.cloneInProgress': '別のリポジトリをクローン中です。完了するまでお待ちください。',
      'error.unavailable': 'Host の PATH から ghq を見つけられませんでした。',
      'error.timeout': 'ghq が時間内に完了しませんでした。',
      'error.generic': 'エラーが発生しました。',
      'error.repos': 'ghq リポジトリを読み込めませんでした。',
    }

    const CSS = `
.dsh-ghq-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.42));
  backdrop-filter: var(--dsw-mask-blur, blur(4px));
}
.dsh-ghq-card {
  width: min(700px, 100%);
  max-height: min(720px, calc(100vh - 32px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-panel, 28px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, 0 24px 64px rgba(0, 0, 0, 0.24));
  font-family: var(--dsw-font-family, inherit);
}
.dsh-ghq-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 22px 24px 12px;
}
.dsh-ghq-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
}
.dsh-ghq-description {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-ghq-root {
  margin-top: 2px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary);
  word-break: break-all;
}
.dsh-ghq-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 24px 12px;
}
.dsh-ghq-input {
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  outline: none;
}
.dsh-ghq-input:focus {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent);
}
.dsh-ghq-input::placeholder {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.8;
}
.dsh-ghq-button {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--dsw-radius-md, 12px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-ghq-button:disabled {
  cursor: default;
  opacity: 0.4;
}
.dsh-ghq-button-primary {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base));
}
.dsh-ghq-button-outline {
  border: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
  background: transparent;
}
.dsh-ghq-button-ghost {
  padding: 0 10px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-ghq-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 12px 8px;
}
.dsh-ghq-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dsh-ghq-repo {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.dsh-ghq-repo[aria-current='true'] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.dsh-ghq-repo-name {
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  word-break: break-all;
}
.dsh-ghq-repo-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary);
  word-break: break-all;
}
.dsh-ghq-status {
  padding: 24px 12px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ghq-alert {
  margin: 0 0 12px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-word;
}
.dsh-ghq-notice {
  margin: 0 0 12px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-ghq-divider {
  height: 1px;
  margin: 8px 24px 16px;
  background: var(--dsw-alias-border-l1);
}
.dsh-ghq-clone {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 24px 16px;
}
.dsh-ghq-clone-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
}
.dsh-ghq-clone-description {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-ghq-clone-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dsh-ghq-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-ghq-footer-spacer {
  flex: 1;
}
.dsh-ghq-body-alert {
  margin: 0 0 12px;
}
@media (hover: hover) {
  .dsh-ghq-button:hover:not(:disabled),
  .dsh-ghq-repo:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  }
  .dsh-ghq-button-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-bg-base)));
  }
  .dsh-ghq-repo[aria-current='true']:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
  }
}
@media (pointer: coarse) {
  .dsh-ghq-input {
    font-size: 16px;
  }
}
@media (max-width: 520px) {
  .dsh-ghq-header,
  .dsh-ghq-toolbar,
  .dsh-ghq-clone,
  .dsh-ghq-footer {
    padding-left: 16px;
    padding-right: 16px;
  }
  .dsh-ghq-divider {
    margin-left: 16px;
    margin-right: 16px;
  }
  .dsh-ghq-clone-row {
    flex-wrap: wrap;
  }
  .dsh-ghq-clone-row .dsh-ghq-input {
    flex-basis: 100%;
  }
  .dsh-ghq-footer {
    flex-wrap: wrap;
  }
}
`

    function isRecord(value: unknown): value is Record<string, unknown> {
      return typeof value === 'object' && value !== null && !Array.isArray(value)
    }

    function errorText(error: unknown): string {
      if (isRecord(error)) {
        const message = error['message']
        if (typeof message === 'string' && message.trim() !== '') return message
      }
      return String(error)
    }

    async function readJson(response: Response): Promise<Record<string, unknown>> {
      const text = await response.text()
      let payload: unknown = null
      if (text !== '') {
        try {
          payload = JSON.parse(text)
        } catch {
          payload = null
        }
      }
      if (!response.ok) {
        const message = isRecord(payload) && typeof payload['message'] === 'string'
          ? payload['message']
          : `HTTP ${String(response.status)}`
        const error = new Error(message) as Error & { code?: string }
        if (isRecord(payload) && typeof payload['code'] === 'string') error.code = payload['code']
        throw error
      }
      return isRecord(payload) ? payload : {}
    }

    function sanitizeRepos(value: unknown): GhqRepo[] {
      if (!Array.isArray(value)) return []
      const repos: GhqRepo[] = []
      for (const item of value) {
        if (!isRecord(item)) continue
        if (typeof item['path'] !== 'string' || typeof item['name'] !== 'string') continue
        repos.push({ name: item['name'], path: item['path'] })
      }
      return repos
    }

    function friendlyError(error: unknown, t: Translate, fallbackKey: string): string {
      if (isRecord(error)) {
        const code = error['code']
        if (typeof code === 'string') {
          switch (code) {
            case 'INVALID_REPOSITORY':
              return t('error.invalid')
            case 'CLONE_IN_PROGRESS':
              return t('error.cloneInProgress')
            case 'GHQ_UNAVAILABLE':
              return t('error.unavailable')
            case 'GHQ_TIMEOUT':
              return t('error.timeout')
            default:
              break
          }
        }
      }
      const message = errorText(error)
      return message === '' || message === 'undefined' ? t(fallbackKey) : message
    }

    function FolderIcon(): ReactElement {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M1.8 4.2c0-.66.54-1.2 1.2-1.2h3l1.3 1.6h5.7c.66 0 1.2.54 1.2 1.2v6.4c0 .66-.54 1.2-1.2 1.2H3c-.66 0-1.2-.54-1.2-1.2z' }))
    }

    function BrowseFallback({ t, onClose }: { t: Translate; onClose: () => void }): ReactElement {
      const titleId = useId()
      const cardRef = useRef<HTMLDivElement | null>(null)
      const backRef = useRef<HTMLButtonElement | null>(null)

      useEffect(() => {
        backRef.current?.focus()
        const onKeyDown = (event: KeyboardEvent): void => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          onClose()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => { document.removeEventListener('keydown', onKeyDown) }
      }, [onClose])

      const backdrop = h('div', {
        className: 'dsh-ghq-backdrop',
        onMouseDown: (event: SyntheticMouseEvent) => {
          if (event.target === event.currentTarget) onClose()
        },
      }, h('div', {
        ref: cardRef,
        className: 'dsh-ghq-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        tabIndex: -1,
        onKeyDown: (event: SyntheticKeyboardEvent) => {
          if (event.key !== 'Tab') return
          event.preventDefault()
          backRef.current?.focus()
        },
      },
      h('div', { className: 'dsh-ghq-header' },
        h('h2', { className: 'dsh-ghq-title', id: titleId }, t('browse.title')),
        h('p', { className: 'dsh-ghq-description' }, t('browse.unavailable')),
      ),
      h('div', { className: 'dsh-ghq-footer' },
        h('span', { className: 'dsh-ghq-footer-spacer' }),
        h('button', { ref: backRef, type: 'button', className: 'dsh-ghq-button dsh-ghq-button-outline', onClick: onClose }, t('browse.back')),
      )))
      return ReactDOM.createPortal(h(React.Fragment, null, h('style', null, CSS), backdrop), document.body)
    }

    function GhqDirectoryFlow(props: GhqDirectoryFlowProps): ReactNode {
      const { open, busy, onPicked, onCancel, renderFactorySlot, t } = props
      const [browsing, setBrowsing] = useState(false)
      const [repos, setRepos] = useState<GhqRepo[]>([])
      const [root, setRoot] = useState('')
      const [listState, setListState] = useState<ListState>('idle')
      const [listError, setListError] = useState('')
      const [query, setQuery] = useState('')
      const [selectedPath, setSelectedPath] = useState<string | null>(null)
      const [cloneSource, setCloneSource] = useState('')
      const [cloning, setCloning] = useState(false)
      const [cloneError, setCloneError] = useState('')
      const [cloneNotice, setCloneNotice] = useState(false)
      const titleId = useId()
      const searchRef = useRef<HTMLInputElement | null>(null)
      const cardRef = useRef<HTMLDivElement | null>(null)
      const restoreRef = useRef<HTMLElement | null>(null)
      const loadController = useRef<AbortController | null>(null)
      const requestSeq = useRef(0)
      const aliveRef = useRef(true)
      const cloneController = useRef<AbortController | null>(null)
      const cloneSeq = useRef(0)
      const composingRef = useRef(false)
      const rowRefs = useRef(new Map<string, HTMLButtonElement>())
      const tRef = useRef(t)
      tRef.current = t

      useEffect(() => {
        aliveRef.current = true
        return () => {
          aliveRef.current = false
          loadController.current?.abort()
          cloneController.current?.abort()
          requestSeq.current += 1
          cloneSeq.current += 1
        }
      }, [])

      const loadRepos = useCallback(async (): Promise<void> => {
        loadController.current?.abort()
        const controller = new AbortController()
        loadController.current = controller
        const seq = ++requestSeq.current
        setListState('loading')
        setListError('')
        try {
          const response = await fetch(REPOS_ROUTE, {
            headers: { accept: 'application/json' },
            signal: controller.signal,
          })
          const payload = await readJson(response)
          if (seq !== requestSeq.current) return
          const nextRepos = sanitizeRepos(payload['repos'])
          setRepos(nextRepos)
          setRoot(typeof payload['root'] === 'string' ? payload['root'] : '')
          setListState('ready')
        } catch (error) {
          if (controller.signal.aborted || seq !== requestSeq.current) return
          setListState('error')
          setListError(friendlyError(error, tRef.current, 'error.repos'))
        }
      }, [])

      useEffect(() => {
        if (!open) {
          loadController.current?.abort()
          requestSeq.current += 1
          cloneController.current?.abort()
          cloneController.current = null
          cloneSeq.current += 1
          composingRef.current = false
          setBrowsing(false)
          setRepos([])
          setRoot('')
          setListState('idle')
          setListError('')
          setQuery('')
          setSelectedPath(null)
          setCloneSource('')
          setCloning(false)
          setCloneError('')
          setCloneNotice(false)
          return
        }
        cloneController.current?.abort()
        cloneController.current = null
        cloneSeq.current += 1
        composingRef.current = false
        setBrowsing(false)
        setQuery('')
        setSelectedPath(null)
        setCloneSource('')
        setCloning(false)
        setCloneError('')
        setCloneNotice(false)
        setListState('loading')
        void loadRepos()
      }, [open, loadRepos])

      useEffect(() => {
        if (!open) return undefined
        const active = document.activeElement
        restoreRef.current = active instanceof HTMLElement ? active : null
        return () => {
          const target = restoreRef.current
          if (target !== null && target.isConnected) {
            target.focus()
          }
        }
      }, [open])

      useEffect(() => {
        if (!open || browsing) return undefined
        const timer = window.setTimeout(() => {
          searchRef.current?.focus()
        }, 0)
        return () => {
          window.clearTimeout(timer)
        }
      }, [open, browsing])

      const ownerBusy = Boolean(busy)
      const controlsBusy = ownerBusy || cloning

      const dismiss = useCallback((): void => {
        if (ownerBusy) return
        cloneController.current?.abort()
        cloneController.current = null
        cloneSeq.current += 1
        setCloning(false)
        setCloneError('')
        onCancel()
      }, [ownerBusy, onCancel])

      useEffect(() => {
        if (!open || browsing) return undefined
        const onKeyDown = (event: KeyboardEvent): void => {
          if (event.key !== 'Escape' || ownerBusy || event.isComposing) return
          event.preventDefault()
          dismiss()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => { document.removeEventListener('keydown', onKeyDown) }
      }, [open, browsing, ownerBusy, dismiss])

      useEffect(() => {
        if (selectedPath === null || listState !== 'ready') return
        if (!repos.some(repo => repo.path === selectedPath)) setSelectedPath(null)
      }, [repos, selectedPath, listState])

      const filtered = useMemo<GhqRepo[]>(() => {
        const needle = query.trim().toLowerCase()
        if (needle === '') return repos
        return repos.filter(repo => repo.name.toLowerCase().includes(needle) || repo.path.toLowerCase().includes(needle))
      }, [repos, query])

      const selectedRepo = listState !== 'ready' || selectedPath === null
        ? undefined
        : filtered.find(repo => repo.path === selectedPath)

      const pickPath = useCallback((path: string): void => {
        if (controlsBusy) return
        onPicked(path)
      }, [controlsBusy, onPicked])

      const submitSearch = useCallback((event: SyntheticKeyboardEvent): void => {
        if (event.key !== 'Enter' || composingRef.current || event.nativeEvent.isComposing) return
        event.preventDefault()
        if (listState !== 'ready') return
        const target = selectedRepo ?? (filtered.length === 1 ? filtered[0] : undefined)
        if (target !== undefined) pickPath(target.path)
      }, [filtered, listState, pickPath, selectedRepo])

      const submitClone = useCallback(async (event: SyntheticSubmitEvent): Promise<void> => {
        event.preventDefault()
        if (composingRef.current) return
        const source = cloneSource.trim()
        if (source === '' || controlsBusy) {
          if (source === '') setCloneError(t('error.invalid'))
          return
        }
        const controller = new AbortController()
        cloneController.current?.abort()
        cloneController.current = controller
        const seq = ++cloneSeq.current
        setCloning(true)
        setCloneError('')
        setCloneNotice(false)
        try {
          const response = await fetch(CLONE_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ source }),
            signal: controller.signal,
          })
          const payload = await readJson(response)
          if (!aliveRef.current || seq !== cloneSeq.current || controller.signal.aborted) return
          cloneController.current = null
          const nextRepos = sanitizeRepos(payload['repos'])
          setRepos(nextRepos)
          setRoot(typeof payload['root'] === 'string' ? payload['root'] : '')
          setListState('ready')
          setListError('')
          setCloning(false)
          const clonedPath = payload['path']
          if (typeof clonedPath === 'string' && clonedPath !== '') {
            setCloneSource('')
            setSelectedPath(clonedPath)
            onPicked(clonedPath)
            return
          }
          setCloneSource('')
          setQuery('')
          setSelectedPath(null)
          setCloneNotice(true)
        } catch (error) {
          if (!aliveRef.current || seq !== cloneSeq.current || controller.signal.aborted) return
          cloneController.current = null
          setCloning(false)
          setCloneError(friendlyError(error, t, 'error.generic'))
        }
      }, [cloneSource, controlsBusy, onPicked, t])

      const handleRepoKeyDown = useCallback((event: SyntheticKeyboardEvent, index: number): void => {
        const repo = filtered[index]
        if (repo === undefined) return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          let nextIndex = index
          if (event.key === 'ArrowDown') nextIndex = Math.min(filtered.length - 1, index + 1)
          else if (event.key === 'ArrowUp') nextIndex = Math.max(0, index - 1)
          else if (event.key === 'Home') nextIndex = 0
          else if (event.key === 'End') nextIndex = filtered.length - 1
          const next = filtered[nextIndex]
          if (next !== undefined) {
            setSelectedPath(next.path)
            window.requestAnimationFrame(() => { rowRefs.current.get(next.path)?.focus() })
          }
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          pickPath(repo.path)
        }
      }, [filtered, pickPath])

      const handleCardKeyDown = useCallback((event: SyntheticKeyboardEvent): void => {
        if (event.key !== 'Tab') return
        const rootElement = cardRef.current
        if (rootElement === null) return
        const focusable = Array.from(rootElement.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
        )).filter(element => element.getClientRects().length > 0)
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (first === undefined || last === undefined) return
        const active = document.activeElement
        if (!(active instanceof HTMLElement) || !rootElement.contains(active) || !focusable.includes(active)) {
          event.preventDefault()
          const next = event.shiftKey ? last : first
          next.focus()
          return
        }
        if (event.shiftKey && active === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && active === last) {
          event.preventDefault()
          first.focus()
        }
      }, [])

      if (!open) return null

      if (browsing) {
        return renderFactorySlot('directory.browser.web', {
          open: true,
          busy: Boolean(busy),
          onPicked,
          onCancel: () => { setBrowsing(false) },
          onError: (message: string) => {
            setBrowsing(false)
            props.onError(message)
          },
        }, {
          fallback: h(BrowseFallback, { t, onClose: () => { setBrowsing(false) } }),
        })
      }

      const activePath = selectedPath !== null && filtered.some(repo => repo.path === selectedPath)
        ? selectedPath
        : filtered[0]?.path

      const listBody = listState === 'loading' || listState === 'idle'
        ? h('div', { className: 'dsh-ghq-status', role: 'status' }, t('list.loading'))
        : listState === 'error'
          ? h('div', { className: 'dsh-ghq-body-alert' },
            h('div', { className: 'dsh-ghq-alert', role: 'alert' }, listError),
            h('button', {
              type: 'button',
              className: 'dsh-ghq-button dsh-ghq-button-outline',
              disabled: controlsBusy,
              onClick: () => { void loadRepos() },
            }, t('list.retry')))
          : filtered.length === 0
            ? h('div', { className: 'dsh-ghq-status' }, repos.length === 0 ? t('list.empty') : t('list.noMatches'))
            : h('div', { className: 'dsh-ghq-list', role: 'listbox', 'aria-label': t('dialog.title') },
              filtered.map((repo, index) => h('button', {
                key: repo.path,
                ref: (node: HTMLButtonElement | null) => {
                  if (node === null) rowRefs.current.delete(repo.path)
                  else rowRefs.current.set(repo.path, node)
                },
                type: 'button',
                role: 'option',
                className: 'dsh-ghq-repo',
                'aria-selected': selectedPath === repo.path,
                'aria-current': selectedPath === repo.path ? 'true' : undefined,
                tabIndex: repo.path === activePath ? 0 : -1,
                title: repo.path,
                disabled: controlsBusy,
                onClick: () => { setSelectedPath(repo.path) },
                onDoubleClick: () => { pickPath(repo.path) },
                onKeyDown: (event: SyntheticKeyboardEvent) => { handleRepoKeyDown(event, index) },
              },
              h('span', { className: 'dsh-ghq-repo-name' }, repo.name),
              repo.path === repo.name ? null : h('span', { className: 'dsh-ghq-repo-path' }, repo.path))))

      const content = h('div', { className: 'dsh-ghq-body' }, listBody)

      const cloneSection = h(React.Fragment, null,
        h('div', { className: 'dsh-ghq-divider' }),
        h('form', { className: 'dsh-ghq-clone', onSubmit: submitClone },
          h('h3', { className: 'dsh-ghq-clone-title' }, t('clone.title')),
          h('p', { className: 'dsh-ghq-clone-description' }, t('clone.description')),
          h('div', { className: 'dsh-ghq-clone-row' },
            h('input', {
              className: 'dsh-ghq-input',
              type: 'text',
              value: cloneSource,
              'aria-label': t('clone.label'),
              placeholder: t('clone.placeholder'),
              autoComplete: 'off',
              spellCheck: false,
              disabled: controlsBusy,
              onChange: (event: SyntheticChangeEvent) => { setCloneSource(event.target.value) },
              onCompositionStart: () => { composingRef.current = true },
              onCompositionEnd: () => { composingRef.current = false },
              onBlur: () => { composingRef.current = false },
            }),
            h('button', {
              type: 'submit',
              className: 'dsh-ghq-button dsh-ghq-button-outline',
              disabled: controlsBusy || cloneSource.trim() === '',
            }, cloning ? t('clone.submitting') : t('clone.submit'))),
          cloneError === '' ? null : h('div', { className: 'dsh-ghq-alert', role: 'alert' }, cloneError),
          cloneNotice ? h('div', { className: 'dsh-ghq-notice', role: 'status' }, t('clone.needsSelection')) : null))

      const footer = h('div', { className: 'dsh-ghq-footer' },
        h('button', {
          type: 'button',
          className: 'dsh-ghq-button dsh-ghq-button-ghost',
          disabled: controlsBusy,
          onClick: () => { setBrowsing(true) },
        }, h(FolderIcon), t('browse')),
        h('span', { className: 'dsh-ghq-footer-spacer' }),
        h('button', {
          type: 'button',
          className: 'dsh-ghq-button dsh-ghq-button-outline',
          disabled: ownerBusy,
          onClick: () => { dismiss() },
        }, t('cancel')),
        h('button', {
          type: 'button',
          className: 'dsh-ghq-button dsh-ghq-button-primary',
          disabled: controlsBusy || selectedRepo === undefined,
          onClick: () => {
            if (selectedRepo !== undefined) pickPath(selectedRepo.path)
          },
        }, busy ? t('opening') : t('open')))

      const header = h('div', { className: 'dsh-ghq-header' },
        h('h2', { className: 'dsh-ghq-title', id: titleId }, t('dialog.title')),
        h('p', { className: 'dsh-ghq-description' }, t('dialog.description')),
        root === '' ? null : h('div', { className: 'dsh-ghq-root', title: root }, t('root.label', { root })))

      const toolbar = h('div', { className: 'dsh-ghq-toolbar' },
        h('input', {
          ref: searchRef,
          className: 'dsh-ghq-input',
          type: 'search',
          value: query,
          'aria-label': t('search.label'),
          placeholder: t('search.placeholder'),
          autoComplete: 'off',
          spellCheck: false,
          disabled: controlsBusy,
          onChange: (event: SyntheticChangeEvent) => { setQuery(event.target.value) },
          onKeyDown: submitSearch,
          onCompositionStart: () => { composingRef.current = true },
          onCompositionEnd: () => { composingRef.current = false },
          onBlur: () => { composingRef.current = false },
        }),
        h('button', {
          type: 'button',
          className: 'dsh-ghq-button dsh-ghq-button-ghost',
          disabled: controlsBusy || listState === 'loading',
          onClick: () => { void loadRepos() },
        }, t('list.refresh')))

      const tree = h('div', {
        className: 'dsh-ghq-backdrop',
        onMouseDown: (event: SyntheticMouseEvent) => {
          if (event.target === event.currentTarget && !ownerBusy) dismiss()
        },
      }, h('div', {
        ref: cardRef,
        className: 'dsh-ghq-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        tabIndex: -1,
        onKeyDown: handleCardKeyDown,
      }, header, toolbar, content, cloneSection, footer))

      return ReactDOM.createPortal(
        h(React.Fragment, null, h('style', null, CSS), tree),
        document.body,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx: ClientContext): void {
        ctx.effect(() => ctx.locale.register(NS, { en, ja }), 'dsh-ghq: dictionaries')
        for (const hole of [
          'sidebar.workspaces.directoryFlow',
          'conversation.hero.workspace.directoryFlow',
          'workspace.picker.directoryFlow',
          'workspace.dialogs.directoryFlow',
        ]) {
          ctx.slots.inject(hole, () => ctx.slots.register({
            name: hole,
            id: 'dsh-ghq.directory-flow',
            locale: NS,
            priority: -100,
          }, GhqDirectoryFlow))
        }
      },
    }
  },
})
