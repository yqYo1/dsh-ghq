/**
 * Host half of the ghq workspace integration.
 *
 * It exposes owner-only HTTP routes consumed by the Client picker, plus a
 * model-facing `ghq` tool over the same operations. `ghq` is looked up on the
 * Host PATH and executed through `ctx.subprocess`; repository arguments are
 * passed as one argv entry and never through a shell.
 */
import { homedir } from 'node:os'
import { isAbsolute, relative, sep } from 'node:path'

export const inject = ['webServer', 'subprocess']

const ROUTE_PREFIX = '/dsh-ghq'
const MAX_BODY_BYTES = 16 * 1024
const ROOT_TIMEOUT_MS = 5_000
const LIST_TIMEOUT_MS = 20_000
const CLONE_TIMEOUT_MS = 10 * 60 * 1000
const TOOL_TIMEOUT_MS = CLONE_TIMEOUT_MS + 2 * (LIST_TIMEOUT_MS + ROOT_TIMEOUT_MS) + 5_000
const GHQ_STDOUT_MAX_BYTES = 4 * 1024 * 1024
const GHQ_STDERR_MAX_BYTES = 128 * 1024
const GHQ_GRACE_MS = 3_000

export type GhqErrorCode =
  | 'INVALID_REPOSITORY'
  | 'CLONE_IN_PROGRESS'
  | 'GHQ_UNAVAILABLE'
  | 'GHQ_TIMEOUT'
  | 'GHQ_CANCELLED'
  | 'GHQ_COMMAND_FAILED'
  | 'GHQ_SPAWN_FAILED'

export interface GhqRepo {
  name: string
  path: string
}

/** Failure with a stable code the HTTP layer maps to a status. */
export class GhqError extends Error {
  readonly code: GhqErrorCode

  constructor(code: GhqErrorCode, message: string) {
    super(message)
    this.name = 'GhqError'
    this.code = code
  }
}

/**
 * Validate one repository argument before handing it to ghq.
 * @param input - raw user or model input.
 * @returns the trimmed repository string, or null when unusable.
 */
export function normalizeRepoSpec(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (value.length === 0 || value.length > 2048) return null
  if (value.startsWith('-')) return null
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return null
  return value
}

/**
 * Derive the host-qualified repository tail of a specification.
 * @param spec - validated repository specification.
 * @returns `host/owner/repo` when a host is present, else the last two segments.
 */
export function repoIdentity(spec: string): string | undefined {
  let value = spec.trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  let host = ''
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    try {
      const url = new URL(value)
      host = url.hostname
      value = url.pathname
    } catch {
      return undefined
    }
  } else if (/^[^/]+@[^/:]+:/.test(value)) {
    const separator = value.indexOf(':')
    host = value.slice(value.indexOf('@') + 1, separator)
    value = value.slice(separator + 1)
  } else {
    const parts = value.split('/').filter(Boolean)
    if (parts.length >= 3 && /^[^/]+\.[^/]+$/.test(parts[0])) {
      host = parts[0]
      value = parts.slice(1).join('/')
    }
  }
  value = value.replace(/\.git$/i, '')
  const parts = value.split('/').filter(Boolean)
  if (parts.length === 0) return undefined
  const tail = host === '' ? parts.slice(-2).join('/') : parts.join('/')
  return host === '' ? tail : `${host.toLowerCase()}/${tail}`
}

/**
 * Parse `ghq list --full-path` output and derive display names relative to the
 * ghq root when possible.
 * @param stdout - raw command output.
 * @param root - ghq root reported by `ghq root`, or an empty string.
 * @returns sorted unique repositories.
 */
export function parseRepoList(stdout: string, root: string): GhqRepo[] {
  const repos: GhqRepo[] = []
  const seen = new Set<string>()
  for (const rawLine of stdout.split(/\r?\n/)) {
    const path = rawLine.trim()
    if (path.length === 0 || seen.has(path)) continue
    seen.add(path)
    let name = path
    if (root !== '') {
      const rel = relative(root, path)
      if (rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)) name = rel.split(sep).join('/')
    }
    repos.push({ name, path })
  }
  return repos.sort((left, right) => left.name.localeCompare(right.name) || left.path.localeCompare(right.path))
}

function slashPath(value: string): string {
  return value.replace(/\\/g, '/')
}

export interface SubprocessOutputRead {
  text: string
  nextOffset: number
  lossy: boolean
}

export interface SubprocessOutputReader {
  readFrom(fromByte: number): SubprocessOutputRead
}

export interface SubprocessCollectedOutputs {
  readonly stdout?: SubprocessOutputReader
  readonly stderr?: SubprocessOutputReader
}

export interface SubprocessOutcome {
  exitCode: number | null
  signal: string | null
}

export interface SubprocessHandle {
  readonly collected: SubprocessCollectedOutputs
  readonly done: Promise<SubprocessOutcome>
}

export interface SubprocessSpawnSpec {
  argv: readonly string[]
  cwd: string
  stdio: {
    stdin: 'ignore'
    stdout: { maxBytes: number }
    stderr: { maxBytes: number }
  }
  graceMs: number
  signal: AbortSignal
}

export interface SubprocessService {
  resolveExecutable(
    command: string,
    env?: Readonly<Record<string, string>>,
    signal?: AbortSignal,
  ): Promise<string>
  spawn(spec: SubprocessSpawnSpec): SubprocessHandle
}

export interface GhqOperations {
  list(signal?: AbortSignal): Promise<{ root: string; repos: GhqRepo[] }>
  clone(source: unknown, signal?: AbortSignal): Promise<{ path: string | null; root: string; repos: GhqRepo[] }>
}

/**
 * Create the ghq operations shared by the HTTP routes and the agent tool.
 * @param options - operation dependencies.
 * @param options.subprocess - the DSH subprocess service.
 * @param options.cwd - working directory for ghq commands.
 * @returns list and clone operations.
 */
export function createGhqOperations({
  subprocess,
  cwd = homedir(),
}: {
  subprocess: SubprocessService
  cwd?: string
}): GhqOperations {
  let cloneActive = false

  const executable = async (signal?: AbortSignal): Promise<string> => {
    try {
      return await subprocess.resolveExecutable('ghq', undefined, signal)
    } catch (error) {
      if (signal?.aborted) throw new GhqError('GHQ_CANCELLED', 'ghq command was cancelled.')
      throw new GhqError('GHQ_UNAVAILABLE', `ghq could not be found on the Host PATH: ${errorText(error)}`)
    }
  }

  /**
   * Run one ghq command with collected output and a bounded deadline.
   * @param args - ghq arguments.
   * @param options - run limits.
   * @returns stdout.
   */
  const run = async (
    args: string[],
    { timeoutMs, signal }: { timeoutMs: number; signal?: AbortSignal },
  ): Promise<string> => {
    const program = await executable(signal)
    const controller = new AbortController()
    let timedOut = false
    const onAbort = (): void => { controller.abort() }
    if (signal?.aborted) controller.abort()
    else signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    try {
      const handle = subprocess.spawn({
        argv: [program, ...args],
        cwd,
        stdio: {
          stdin: 'ignore',
          stdout: { maxBytes: GHQ_STDOUT_MAX_BYTES },
          stderr: { maxBytes: GHQ_STDERR_MAX_BYTES },
        },
        graceMs: GHQ_GRACE_MS,
        signal: controller.signal,
      })
      const outcome = await handle.done
      const stdout = handle.collected.stdout?.readFrom(0).text ?? ''
      const stderr = handle.collected.stderr?.readFrom(0).text ?? ''
      if (timedOut) {
        throw new GhqError('GHQ_TIMEOUT', `ghq ${args[0] ?? ''} timed out after ${Math.round(timeoutMs / 1000)} seconds.`)
      }
      if (signal?.aborted) throw new GhqError('GHQ_CANCELLED', 'ghq command was cancelled.')
      if (outcome.exitCode !== 0) {
        const detail = stderr.trim() || stdout.trim()
        throw new GhqError(
          'GHQ_COMMAND_FAILED',
          detail !== '' ? detail : `ghq ${args[0] ?? ''} exited with code ${String(outcome.exitCode)}.`,
        )
      }
      return stdout
    } catch (error) {
      if (error instanceof GhqError) throw error
      if (timedOut) {
        throw new GhqError('GHQ_TIMEOUT', `ghq ${args[0] ?? ''} timed out after ${Math.round(timeoutMs / 1000)} seconds.`)
      }
      if (signal?.aborted) throw new GhqError('GHQ_CANCELLED', 'ghq command was cancelled.')
      throw new GhqError('GHQ_SPAWN_FAILED', `Could not run ghq: ${errorText(error)}`)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }

  /**
   * List the repositories ghq manages.
   * @param signal - caller cancellation.
   * @returns the ghq root and sorted repositories.
   */
  const list = async (signal?: AbortSignal): Promise<{ root: string; repos: GhqRepo[] }> => {
    let root = ''
    try {
      root = (await run(['root'], { timeoutMs: ROOT_TIMEOUT_MS, signal })).trim()
    } catch (error) {
      if (!(error instanceof GhqError) || error.code !== 'GHQ_COMMAND_FAILED') throw error
    }
    const stdout = await run(['list', '--full-path'], { timeoutMs: LIST_TIMEOUT_MS, signal })
    return { root, repos: parseRepoList(stdout, root) }
  }

  /**
   * Clone one repository with ghq and resolve its directory.
   * @param source - repository specification from the user.
   * @param signal - caller cancellation.
   * @returns the resolved path when one was identified, plus the refreshed list.
   */
  const clone = async (
    source: unknown,
    signal?: AbortSignal,
  ): Promise<{ path: string | null; root: string; repos: GhqRepo[] }> => {
    const normalized = normalizeRepoSpec(source)
    if (normalized === null) {
      throw new GhqError('INVALID_REPOSITORY', 'Enter a repository such as owner/repo or a Git URL.')
    }
    if (cloneActive) throw new GhqError('CLONE_IN_PROGRESS', 'Another repository clone is already running.')
    cloneActive = true
    try {
      const before = await list(signal)
      await run(['get', normalized], { timeoutMs: CLONE_TIMEOUT_MS, signal })
      const after = await list(signal)
      const beforePaths = new Set(before.repos.map(repo => repo.path))
      const identity = repoIdentity(normalized)
      const needle = identity === undefined ? undefined : `/${identity.toLowerCase()}`
      const matched = needle === undefined
        ? undefined
        : after.repos.find(repo => slashPath(repo.path).toLowerCase().endsWith(needle))
      const added = after.repos.filter(repo => !beforePaths.has(repo.path))
      let path: string | null = null
      if (added.length === 1) {
        path = added[0].path
      } else if (matched !== undefined && added.some(repo => repo.path === matched.path)) {
        path = matched.path
      } else if (added.length === 0) {
        path = matched?.path ?? null
      }
      return { path, root: after.root, repos: after.repos }
    } finally {
      cloneActive = false
    }
  }

  return { list, clone }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

interface HttpRequest extends AsyncIterable<Uint8Array | string> {
  method?: string | undefined
  headers: Record<string, string | string[] | undefined>
  once(event: 'aborted', listener: () => void): unknown
  resume(): void
}

interface HttpResponse {
  statusCode: number
  readonly writableEnded: boolean
  setHeader(name: string, value: string): void
  end(body?: string): void
  once(event: 'close', listener: () => void): unknown
}

interface PeerScope {
  readonly principal: { readonly kind: string }
}

interface WebServer {
  register(route: {
    kind: 'exact'
    auth: 'required'
    path: string
    handler: (req: HttpRequest, res: HttpResponse, peer?: PeerScope) => void | Promise<void>
  }): () => void
}

interface ContentBlock {
  type: 'text'
  text: string
}

type GhqToolValue =
  | { action: 'list'; root: string; repos: GhqRepo[] }
  | { action: 'clone'; root: string; repos: GhqRepo[]; path?: string }

interface ToolDefinition {
  name: string
  description: string
  parameters: Record<string, unknown>
  output: {
    schema: Record<string, unknown>
    render(args: unknown, value: GhqToolValue): ContentBlock[]
  }
  host: 'independent'
  timeoutMs: number
  execute(args: unknown, exec: { signal: AbortSignal }): Promise<GhqToolValue>
}

interface ToolsService {
  register(definition: ToolDefinition): () => void
}

interface ToolScope {
  readonly tools: ToolsService
  effect(callback: () => () => void, label?: string): void
}

interface HostContext {
  readonly webServer: WebServer
  readonly subprocess: SubprocessService
  effect(callback: () => () => void, label?: string): void
  inject(deps: readonly ['tools'], callback: (scope: ToolScope) => void): void
}

function sendJson(res: HttpResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function sendMethodNotAllowed(res: HttpResponse, allow: string): void {
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

async function readBoundedBody(req: HttpRequest): Promise<string | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  const encoder = new TextEncoder()
  for await (const chunk of req) {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk
    size += bytes.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(bytes)
  }
  const merged = new Uint8Array(size)
  let offset = 0
  for (const bytes of chunks) {
    merged.set(bytes, offset)
    offset += bytes.byteLength
  }
  return new TextDecoder().decode(merged)
}

function parseCloneBody(text: string): { source: string } | null {
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(body)) return null
  const source = body['source']
  return typeof source === 'string' ? { source } : null
}

function statusForError(error: unknown): number {
  if (!(error instanceof GhqError)) return 500
  switch (error.code) {
    case 'INVALID_REPOSITORY':
      return 400
    case 'CLONE_IN_PROGRESS':
      return 409
    case 'GHQ_UNAVAILABLE':
      return 503
    case 'GHQ_TIMEOUT':
      return 504
    case 'GHQ_CANCELLED':
      return 408
    case 'GHQ_COMMAND_FAILED':
    case 'GHQ_SPAWN_FAILED':
      return 502
    default:
      return 500
  }
}

function sendError(res: HttpResponse, error: unknown): void {
  if (error instanceof GhqError) {
    sendJson(res, statusForError(error), { code: error.code, message: error.message })
    return
  }
  sendJson(res, 500, { code: 'INTERNAL_ERROR', message: errorText(error) })
}

function requestAbortSignal(req: HttpRequest, res: HttpResponse): AbortSignal {
  const controller = new AbortController()
  req.once('aborted', () => { controller.abort() })
  res.once('close', () => {
    if (!res.writableEnded) controller.abort()
  })
  return controller.signal
}

function registerRoutes(ctx: HostContext, operations: GhqOperations): void {
  const reposPath = `${ROUTE_PREFIX}/repos`
  const clonePath = `${ROUTE_PREFIX}/clone`

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: reposPath,
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'FORBIDDEN', message: 'owner access required' })
        return
      }
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      try {
        const value = await operations.list(requestAbortSignal(req, res))
        sendJson(res, 200, { root: value.root, repos: value.repos })
      } catch (error) {
        sendError(res, error)
      }
    },
  }), `dsh-ghq: GET ${reposPath}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: clonePath,
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        sendJson(res, 403, { code: 'FORBIDDEN', message: 'owner access required' })
        return
      }
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'content-type must be application/json' })
        return
      }
      let text: string | null
      try {
        text = await readBoundedBody(req)
      } catch {
        sendJson(res, 400, { code: 'BAD_REQUEST', message: 'request body unreadable' })
        return
      }
      if (text === null) {
        sendJson(res, 413, { code: 'PAYLOAD_TOO_LARGE', message: 'request body is too large' })
        return
      }
      const body = parseCloneBody(text)
      if (body === null) {
        sendJson(res, 400, { code: 'BAD_REQUEST', message: 'request body must be JSON with string "source"' })
        return
      }
      try {
        const value = await operations.clone(body.source, requestAbortSignal(req, res))
        sendJson(res, 200, { path: value.path, root: value.root, repos: value.repos })
      } catch (error) {
        sendError(res, error)
      }
    },
  }), `dsh-ghq: POST ${clonePath}`)
}

function registerTool(ctx: HostContext, operations: GhqOperations): void {
  ctx.inject(['tools'], (scope) => {
    scope.effect(() => scope.tools.register({
      name: 'ghq',
      description: 'List repositories managed by ghq, or clone a repository into the ghq root. Returns repository names and absolute paths; cloning returns the repository path when it can be determined.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'clone'],
            description: 'List local ghq repositories, or clone one repository.',
          },
          repository: {
            type: 'string',
            description: 'Repository to clone, such as owner/repo or a Git URL. Required when action is "clone".',
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            action: { type: 'string' },
            root: { type: 'string' },
            path: { type: 'string' },
            repos: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  path: { type: 'string' },
                },
                required: ['name', 'path'],
                additionalProperties: false,
              },
            },
          },
          required: ['action', 'root', 'repos'],
          additionalProperties: false,
        },
        render(_args, value) {
          const repos = Array.isArray(value.repos) ? value.repos : []
          const lines: string[] = []
          if ('path' in value && typeof value.path === 'string') lines.push(`Cloned repository: ${value.path}`)
          lines.push(`ghq root: ${value.root !== '' ? value.root : '(unknown)'}`)
          if (repos.length === 0) lines.push('No repositories found.')
          else for (const repo of repos) lines.push(`- ${repo.name} — ${repo.path}`)
          return [{ type: 'text', text: lines.join('\n') }]
        },
      },
      host: 'independent',
      timeoutMs: TOOL_TIMEOUT_MS,
      async execute(args, exec) {
        if (!isRecord(args)) {
          throw new Error('arguments must be an object')
        }
        if (args['action'] === 'list') {
          const value = await operations.list(exec.signal)
          return { action: 'list', root: value.root, repos: value.repos }
        }
        if (args['action'] === 'clone') {
          const repository = args['repository']
          if (typeof repository !== 'string') {
            throw new Error('repository is required when action is "clone"')
          }
          const value = await operations.clone(repository, exec.signal)
          return {
            action: 'clone',
            root: value.root,
            repos: value.repos,
            ...(value.path === null ? {} : { path: value.path }),
          }
        }
        throw new Error('action must be "list" or "clone"')
      },
    }), 'dsh-ghq: agent tool')
  })
}

/**
 * Activate the Host bundle.
 * @param ctx - Host Cordis context.
 */
export function apply(ctx: HostContext): void {
  const operations = createGhqOperations({ subprocess: ctx.subprocess })
  registerRoutes(ctx, operations)
  registerTool(ctx, operations)
}
