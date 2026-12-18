// Comparación de versiones (puro, sin Electron): decide si hay una versión nueva en GitHub.

/** '1.2.3', 'v1.2.3' o '1.2.3-beta.1' → {core:[1,2,3], pre:'beta.1'}; null si no es una versión. */
export function parseVersion(v: string): { core: [number, number, number]; pre: string } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v).trim());
  return m ? { core: [+m[1], +m[2], +m[3]], pre: m[4] ?? '' } : null;
}

/** true si `latest` es estrictamente más nueva que `current`. Una versión sin sufijo (1.0.0) gana a su preliminar (1.0.0-beta). */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i];
  if (a.pre === b.pre) return false;
  if (!a.pre) return true;       // estable > preliminar
  if (!b.pre) return false;
  return a.pre > b.pre;
}

/** Solo se abren enlaces de la página de Releases del propio repositorio. */
export function isReleaseUrl(url: unknown, repo: string): url is string {
  return typeof url === 'string' && url.startsWith(`https://github.com/${repo}/releases/`);
}
