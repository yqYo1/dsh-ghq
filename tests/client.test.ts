import test from 'node:test'
import assert from 'node:assert/strict'

interface CapturedRegistration {
  id: string
  factory(require: (id: string) => unknown): {
    inject: string[]
    apply(ctx: unknown): void
  }
}

test('client registers the four workspace directory-flow holes', async () => {
  let captured: CapturedRegistration | undefined
  Object.assign(globalThis, {
    window: {
      __ModuleLoader__: {
        load(registration: CapturedRegistration) {
          captured = registration
        },
      },
    },
  })
  const clientUrl = new URL('../lib/client.js', import.meta.url).href
  await import(clientUrl)
  if (captured === undefined) throw new Error('client module did not register a factory')

  const reactStub = {
    createElement: () => ({}),
    Fragment: {},
    useCallback: (callback: unknown) => callback,
    useEffect: () => {},
    useId: () => 'id',
    useMemo: (factory: () => unknown) => factory(),
    useRef: (initial: unknown) => ({ current: initial }),
    useState: (initial: unknown) => [initial, () => {}],
  }
  const plugin = captured.factory(id => id === 'react' ? reactStub : { createPortal: () => ({}) })
  const holes: string[] = []
  const ctx = {
    effect(callback: () => () => void) {
      callback()
    },
    locale: { register: () => () => {} },
    slots: {
      inject(hole: string, callback: () => () => void) {
        holes.push(hole)
        callback()
      },
      register: () => () => {},
    },
  }
  plugin.apply(ctx)
  assert.deepEqual(holes.sort(), [
    'conversation.hero.workspace.directoryFlow',
    'sidebar.workspaces.directoryFlow',
    'workspace.dialogs.directoryFlow',
    'workspace.picker.directoryFlow',
  ])
})
