// Minimal ambient surface used by @jsquash/webp's Emscripten modules. The
// package's own emscripten-types.d.ts is not shipped as a global type.
declare namespace EmscriptenWasm {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- mirrors the upstream declaration
  interface Module {}
  interface ModuleOpts {
    noInitialRun?: boolean
    locateFile?: (path: string, prefix: string) => string
  }
  type ModuleFactory<T extends Module = Module> = (moduleOverrides?: ModuleOpts) => Promise<T>
}
