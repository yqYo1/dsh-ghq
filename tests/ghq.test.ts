import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GhqError,
  apply,
  createGhqOperations,
  normalizeRepoSpec,
  parseRepoList,
  repoIdentity,
} from '../src/index.ts'
import type {
  SubprocessHandle,
  SubprocessOutcome,
  SubprocessOutputReader,
  SubprocessService,
  SubprocessSpawnSpec,
} from '../src/index.ts'

function fakeSpawn(stdout = '', stderr = '', exitCode = 0) {
  const output: SubprocessOutputReader = {
    readFrom(offset: number) {
      return { text: offset === 0 ? stdout : '', nextOffset: stdout.length, lossy: false }
    },
  }
  const errors: SubprocessOutputReader = {
    readFrom(offset: number) {
      return { text: offset === 0 ? stderr : '', nextOffset: stderr.length, lossy: false }
    },
  }
  const done: Promise<SubprocessOutcome> = Promise.resolve({ exitCode, signal: null })
  return {
    collected: { stdout: output, stderr: errors },
    done,
    terminate() {},
    waitForExit: async () => true,
  } satisfies SubprocessHandle & { terminate(): void; waitForExit(): Promise<boolean> }
}

type FakeResult = { stdout?: string; stderr?: string; exitCode?: number }

function fakeSubprocess(handler: (args: string[], spec: SubprocessSpawnSpec) => FakeResult | Error): SubprocessService {
  return {
    async resolveExecutable(name: string) {
      if (name !== 'ghq') throw new Error(`unexpected executable ${name}`)
      return '/usr/bin/ghq'
    },
    spawn(spec: SubprocessSpawnSpec) {
      const result = handler(spec.argv.slice(1), spec)
      if (result instanceof Error) throw result
      return fakeSpawn(result.stdout ?? '', result.stderr ?? '', result.exitCode ?? 0)
    },
  }
}

test('normalizeRepoSpec accepts repository specifications and rejects unsafe arguments', () => {
  assert.equal(normalizeRepoSpec('  owner/repo  '), 'owner/repo')
  assert.equal(normalizeRepoSpec('https://github.com/owner/repo.git'), 'https://github.com/owner/repo.git')
  assert.equal(normalizeRepoSpec('git@github.com:owner/repo.git'), 'git@github.com:owner/repo.git')
  assert.equal(normalizeRepoSpec('-u'), null)
  assert.equal(normalizeRepoSpec('owner/repo --shallow'), null)
  assert.equal(normalizeRepoSpec('owner/repo\nother'), null)
  assert.equal(normalizeRepoSpec(''), null)
  assert.equal(normalizeRepoSpec(null), null)
})

test('repoIdentity extracts owner/repo from remote forms', () => {
  assert.equal(repoIdentity('owner/repo'), 'owner/repo')
  assert.equal(repoIdentity('github.com/owner/repo'), 'github.com/owner/repo')
  assert.equal(repoIdentity('https://github.com/owner/repo.git'), 'github.com/owner/repo')
  assert.equal(repoIdentity('ssh://git@github.com/owner/repo.git'), 'github.com/owner/repo')
  assert.equal(repoIdentity('git@github.com:owner/repo.git'), 'github.com/owner/repo')
  assert.equal(repoIdentity('https://gitlab.com/group/subgroup/repo.git'), 'gitlab.com/group/subgroup/repo')
  assert.equal(repoIdentity('repo'), 'repo')
})

test('parseRepoList strips the ghq root, removes duplicates, and sorts', () => {
  const repos = parseRepoList('/home/u/ghq/owner/b\n/home/u/ghq/owner/a\n/home/u/ghq/owner/a\n\n', '/home/u/ghq')
  assert.deepEqual(repos, [
    { name: 'owner/a', path: '/home/u/ghq/owner/a' },
    { name: 'owner/b', path: '/home/u/ghq/owner/b' },
  ])
  assert.deepEqual(parseRepoList('/r/a\n', ''), [{ name: '/r/a', path: '/r/a' }])
})

test('list continues when ghq root fails but reports the repository list', async () => {
  const calls: string[][] = []
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      calls.push(args)
      if (args[0] === 'root') return { stderr: 'unknown command', exitCode: 1 }
      if (args[0] === 'list') return { stdout: '/r/owner/b\n/r/owner/a\n' }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  const value = await operations.list()
  assert.equal(value.root, '')
  assert.deepEqual(value.repos, [
    { name: '/r/owner/a', path: '/r/owner/a' },
    { name: '/r/owner/b', path: '/r/owner/b' },
  ])
  assert.deepEqual(calls[0], ['root'])
  assert.deepEqual(calls[1], ['list', '--full-path'])
})

test('list reports ghq command failures', async () => {
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      return { stderr: 'fatal: not a git repository', exitCode: 1 }
    }),
  })
  await assert.rejects(operations.list(), (error) => {
    assert.ok(error instanceof GhqError)
    assert.equal(error.code, 'GHQ_COMMAND_FAILED')
    assert.equal(error.message, 'fatal: not a git repository')
    return true
  })
})

test('list reports a missing ghq executable', async () => {
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: {
      async resolveExecutable() {
        throw new Error('ENOENT')
      },
      spawn() {
        throw new Error('must not spawn')
      },
    },
  })
  await assert.rejects(operations.list(), (error) => {
    assert.ok(error instanceof GhqError)
    assert.equal(error.code, 'GHQ_UNAVAILABLE')
    return true
  })
})

test('clone returns the newly added repository path', async () => {
  const repos = ['/r/github.com/owner/existing']
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: `${repos.join('\n')}\n` }
      if (args[0] === 'get') {
        repos.push('/r/github.com/owner/new')
        return { stdout: '' }
      }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  const value = await operations.clone('owner/new')
  assert.equal(value.path, '/r/github.com/owner/new')
  assert.equal(value.root, '/r')
  assert.deepEqual(value.repos.map(repo => repo.name), ['github.com/owner/existing', 'github.com/owner/new'])
})

test('clone of an existing repository resolves its existing path', async () => {
  const repos = ['/r/github.com/owner/existing']
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: `${repos.join('\n')}\n` }
      if (args[0] === 'get') return { stdout: '' }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  const value = await operations.clone('https://github.com/owner/existing.git')
  assert.equal(value.path, '/r/github.com/owner/existing')
})

test('clone resolves the added repository instead of a same-named repository on another host', async () => {
  const repos = ['/r/github.com/acme/repo']
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: `${repos.join('\n')}\n` }
      if (args[0] === 'get') {
        repos.push('/r/gitlab.com/acme/repo')
        return { stdout: '' }
      }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  const value = await operations.clone('https://gitlab.com/acme/repo.git')
  assert.equal(value.path, '/r/gitlab.com/acme/repo')
})

test('clone of an existing nested group repository resolves its full path', async () => {
  const repos = ['/r/gitlab.com/group/subgroup/repo']
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: `${repos.join('\n')}\n` }
      if (args[0] === 'get') return { stdout: '' }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  const value = await operations.clone('https://gitlab.com/group/subgroup/repo.git')
  assert.equal(value.path, '/r/gitlab.com/group/subgroup/repo')
})

test('clone rejects invalid input and concurrent clones', async () => {
  const operations = createGhqOperations({
    cwd: '/tmp',
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: '' }
      if (args[0] === 'get') return { stdout: '' }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
  })
  await assert.rejects(operations.clone('-u'), (error) => error instanceof GhqError && error.code === 'INVALID_REPOSITORY')
  const first = operations.clone('owner/one')
  await assert.rejects(operations.clone('owner/two'), (error) => error instanceof GhqError && error.code === 'CLONE_IN_PROGRESS')
  await first
})

test('apply registers the HTTP routes and the ghq tool', () => {
  const routes: string[] = []
  const tools: Array<{ name?: unknown }> = []
  const ctx: Parameters<typeof apply>[0] = {
    subprocess: fakeSubprocess((args) => {
      if (args[0] === 'root') return { stdout: '/r\n' }
      if (args[0] === 'list') return { stdout: '' }
      return new Error(`unexpected ghq arguments: ${args.join(' ')}`)
    }),
    effect(callback) {
      callback()
    },
    webServer: {
      register(route) {
        routes.push(route.path)
        return () => {}
      },
    },
    inject(_deps, callback) {
      callback({
        effect(cb) {
          cb()
        },
        tools: {
          register(definition) {
            tools.push(definition)
            return () => {}
          },
        },
      })
    },
  }
  apply(ctx)
  assert.deepEqual(routes.sort(), ['/dsh-ghq/clone', '/dsh-ghq/repos'])
  assert.equal(tools.length, 1)
  assert.equal(tools[0]?.name, 'ghq')
})
