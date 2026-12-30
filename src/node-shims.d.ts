declare module 'node:os' {
  export function homedir(): string
}

declare module 'node:path' {
  export function isAbsolute(path: string): boolean
  export function relative(from: string, to: string): string
  export const sep: string
}

declare module 'node:test' {
  export default function test(name: string, fn: () => void | Promise<void>): void
}

declare module 'node:assert/strict' {
  interface Assert {
    equal(actual: unknown, expected: unknown, message?: string): void
    deepEqual(actual: unknown, expected: unknown, message?: string): void
    ok(value: unknown, message?: string): asserts value
    rejects(
      promise: Promise<unknown>,
      validator?: (error: unknown) => boolean,
      message?: string,
    ): Promise<void>
  }
  const assert: Assert
  export default assert
}
