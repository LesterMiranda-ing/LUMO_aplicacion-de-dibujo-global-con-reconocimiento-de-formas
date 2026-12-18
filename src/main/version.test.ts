import { describe, it, expect } from 'vitest';
import { parseVersion, isNewer, isReleaseUrl } from './version';

describe('versiones', () => {
  it('lee versiones con y sin v', () => {
    expect(parseVersion('v1.2.3')?.core).toEqual([1, 2, 3]);
    expect(parseVersion('0.5.0')?.core).toEqual([0, 5, 0]);
    expect(parseVersion('1.0.0-beta.1')?.pre).toBe('beta.1');
    for (const bad of ['', 'latest', '1.2', 'v1.2.x', '1.2.3.4']) expect(parseVersion(bad)).toBeNull();
  });
  it('detecta versiones más nuevas', () => {
    expect(isNewer('v0.5.1', '0.5.0')).toBe(true);
    expect(isNewer('0.6.0', '0.5.9')).toBe(true);
    expect(isNewer('1.0.0', '0.99.99')).toBe(true);
    expect(isNewer('v0.10.0', '0.9.0')).toBe(true);          // 10 > 9: no es comparación de texto
  });
  it('no avisa si es igual o más vieja', () => {
    expect(isNewer('v0.5.0', '0.5.0')).toBe(false);
    expect(isNewer('0.4.2', '0.5.0')).toBe(false);
  });
  it('una preliminar no gana a la estable, y la estable gana a su preliminar', () => {
    expect(isNewer('1.0.0-beta', '1.0.0')).toBe(false);
    expect(isNewer('1.0.0', '1.0.0-beta')).toBe(true);
    expect(isNewer('1.0.0-beta.2', '1.0.0-beta.1')).toBe(true);
  });
  it('datos raros nunca producen un aviso', () => {
    expect(isNewer('basura', '0.5.0')).toBe(false);
    expect(isNewer('0.6.0', 'basura')).toBe(false);
  });
  it('solo acepta enlaces de Releases del propio repositorio', () => {
    const repo = 'Dueño/Repo';
    expect(isReleaseUrl('https://github.com/Dueño/Repo/releases/tag/v1.0.0', repo)).toBe(true);
    expect(isReleaseUrl('https://evil.example/Dueño/Repo/releases/tag/v1', repo)).toBe(false);
    expect(isReleaseUrl('https://github.com/otro/Repo/releases/tag/v1', repo)).toBe(false);
    expect(isReleaseUrl('file:///C:/Windows/System32/calc.exe', repo)).toBe(false);
    expect(isReleaseUrl(undefined, repo)).toBe(false);
  });
});
