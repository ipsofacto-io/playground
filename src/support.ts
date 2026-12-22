export function hasJspi(): boolean {
  return typeof WebAssembly.Suspending === "function" && typeof WebAssembly.promising === "function";
}

export function dockerCommand(): string {
  return "git clone https://github.com/ipsofacto-io/examples && cd examples && bash sandbox/launch.sh core";
}
