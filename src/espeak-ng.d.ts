declare module 'espeak-ng' {
  const create: (options: Record<string, unknown>) => Promise<{
    FS: { readFile(path: string, options: { encoding: 'utf8' }): string }
  }>
  export default create
}
