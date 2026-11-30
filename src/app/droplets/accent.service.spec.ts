import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACCENT_CSS_VARIABLES,
  accentVariables,
  applyAccentToDocument,
  applyAccentVariables,
  clearAccentVariables,
  type AccentDocumentTarget,
  type AccentVariableTarget,
} from './accent.service';
import {
  ACCENT_PACKS,
  type AccentPalette,
} from './droplet-registry.service';

const STYLES = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');

/** Parse the `H S% L%` channel strings used by the design tokens. */
function hslChannels(value: string): [number, number, number] {
  const match = /^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(
    value.trim(),
  );
  if (!match) throw new Error(`Invalid HSL channel string: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function hslToRgb(value: string): [number, number, number] {
  const [hue, saturation, lightness] = hslChannels(value);
  const h = ((hue % 360) + 360) % 360 / 360;
  const s = saturation / 100;
  const l = lightness / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = l - c / 2;
  const segment = Math.floor(h * 6) % 6;
  const [r, g, b] =
    segment === 0
      ? [c, x, 0]
      : segment === 1
        ? [x, c, 0]
        : segment === 2
          ? [0, c, x]
          : segment === 3
            ? [0, x, c]
            : segment === 4
              ? [x, 0, c]
              : [c, 0, x];
  return [r, g, b].map((channel) => Math.round((channel + m) * 255)) as [
    number,
    number,
    number,
  ];
}

function relativeLuminance(value: string): number {
  const linear = hslToRgb(value).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** WCAG 2.x contrast ratio for two `H S% L%` colours. */
function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function palette(pack: (typeof ACCENT_PACKS)[number], theme: 'light' | 'dark'): AccentPalette {
  return theme === 'dark' ? pack.dark : pack.light;
}

interface RecordingTarget {
  target: AccentVariableTarget;
  current: Map<string, string>;
  removed: string[];
}

/** A fake element that records the inline custom properties it ends up with. */
function recordingTarget(): RecordingTarget {
  const current = new Map<string, string>();
  const removed: string[] = [];
  return {
    target: {
      style: {
        setProperty: (name: string, value: string): void => {
          current.set(name, value);
        },
        removeProperty: (name: string): void => {
          current.delete(name);
          removed.push(name);
        },
      },
    },
    current,
    removed,
  };
}

function fakeDocument(separateDarkScope = false): {
  doc: AccentDocumentTarget;
  root: RecordingTarget;
  appRoot: RecordingTarget;
  dark: RecordingTarget;
  queried: string[];
} {
  const root = recordingTarget();
  const appRoot = recordingTarget();
  const dark = recordingTarget();
  const queried: string[] = [];
  return {
    root,
    appRoot,
    dark,
    queried,
    doc: {
      documentElement: root.target,
      querySelector: (selector: string): AccentVariableTarget | null => {
        queried.push(selector);
        // In the running app the `.dark` class is on <app-root>, so both
        // selectors usually resolve to the same element.
        if (selector === 'app-root') return appRoot.target;
        if (selector === '.dark') return separateDarkScope ? dark.target : appRoot.target;
        return null;
      },
    },
  };
}

const INDIGO = ACCENT_PACKS.find((pack) => pack.id === 'indigo')!;
const EMERALD = ACCENT_PACKS.find((pack) => pack.id === 'emerald')!;

/**
 * Contrast values documented in the marketplace contract (primary vs its
 * foreground). They are the acceptance reference for the palettes.
 */
const DOCUMENTED_CONTRAST: Record<string, number> = {
  'indigo-light': 6.18,
  'indigo-dark': 5.1,
  'emerald-light': 5.0,
  'emerald-dark': 8.65,
  'amber-light': 7.15,
  'amber-dark': 9.45,
  'rose-light': 5.58,
  'rose-dark': 4.51,
  'ocean-light': 4.76,
  'ocean-dark': 7.14,
  'orchid-light': 6.36,
  'orchid-dark': 4.77,
};

describe('accent pack palettes', () => {
  it('meets WCAG AA 4.5:1 for every light and dark primary/foreground pair', () => {
    for (const pack of ACCENT_PACKS) {
      for (const theme of ['light', 'dark'] as const) {
        const colors = palette(pack, theme);
        const ratio = contrastRatio(colors.primaryForeground, colors.primary);
        expect(
          ratio,
          `${pack.name} ${theme} primary/foreground contrast was ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('matches the contrast values published in the contract', () => {
    for (const pack of ACCENT_PACKS) {
      for (const theme of ['light', 'dark'] as const) {
        const colors = palette(pack, theme);
        const ratio = contrastRatio(colors.primaryForeground, colors.primary);
        const documented = DOCUMENTED_CONTRAST[`${pack.id}-${theme}`];
        expect(documented, `Missing documented contrast for ${pack.id} ${theme}`).toBeDefined();
        expect(
          Math.abs(ratio - documented),
          `${pack.name} ${theme} contrast drifted from the contract (${ratio.toFixed(2)} vs ${documented})`,
        ).toBeLessThan(0.15);
      }
    }
  });

  it('keeps accent and ring aliases equal to primary', () => {
    for (const pack of ACCENT_PACKS) {
      for (const theme of ['light', 'dark'] as const) {
        const colors = palette(pack, theme);
        expect(colors.accent).toBe(colors.primary);
        expect(colors.ring).toBe(colors.primary);
        expect(colors.accentForeground).toBe(colors.primaryForeground);
      }
    }
  });

  it('uses the contract Indigo dark primary (64%) instead of the old 68%', () => {
    expect(ACCENT_PACKS[0]!.id).toBe('indigo');
    expect(ACCENT_PACKS[0]!.dark.primary).toBe('243 82% 64%');
    expect(ACCENT_PACKS[0]!.light.primary).toBe('243 75% 59%');
  });
});

describe('accent application', () => {
  it('maps the palette to the five CSS variables', () => {
    const emerald = ACCENT_PACKS.find((pack) => pack.id === 'emerald')!;
    expect(accentVariables(emerald, 'dark')).toEqual({
      '--primary': '160 70% 46%',
      '--primary-foreground': '230 30% 9%',
      '--accent': '160 70% 46%',
      '--accent-foreground': '230 30% 9%',
      '--ring': '160 70% 46%',
    });
  });

  it('writes every accent variable onto the supplied root', () => {
    const root = recordingTarget();
    const amber = ACCENT_PACKS.find((pack) => pack.id === 'amber')!;

    applyAccentVariables(root.target, amber, 'light');

    expect([...root.current.keys()]).toEqual([...ACCENT_CSS_VARIABLES]);
    expect(root.current.get('--primary')).toBe('38 92% 45%');
    expect(root.current.get('--primary-foreground')).toBe('230 30% 9%');
  });

  it('writes the dark palette to both :root and the .dark app-root scope', () => {
    const fake = fakeDocument();

    applyAccentToDocument(fake.doc, EMERALD, 'dark');

    expect(fake.queried).toContain('app-root');
    expect(fake.queried).toContain('.dark');
    expect(fake.root.current.get('--primary')).toBe('160 70% 46%');
    expect(fake.appRoot.current.get('--primary')).toBe('160 70% 46%');
    expect(fake.appRoot.current.get('--primary-foreground')).toBe('230 30% 9%');
    expect(fake.root.removed).toEqual([]);
    expect(fake.appRoot.removed).toEqual([]);
  });

  it('also writes to a .dark element that is not the app-root host', () => {
    const fake = fakeDocument(true);

    applyAccentToDocument(fake.doc, EMERALD, 'dark');

    expect(fake.dark.current.get('--primary')).toBe('160 70% 46%');
    expect(fake.dark.current.get('--primary-foreground')).toBe('230 30% 9%');
  });

  it('clears the inline overrides on every scope when Indigo is applied', () => {
    const fake = fakeDocument(true);
    applyAccentToDocument(fake.doc, EMERALD, 'dark');

    applyAccentToDocument(fake.doc, INDIGO, 'dark');

    expect(fake.root.current.size).toBe(0);
    expect(fake.appRoot.current.size).toBe(0);
    expect(fake.dark.current.size).toBe(0);
    expect(fake.root.removed).toEqual([...ACCENT_CSS_VARIABLES]);
    expect(fake.appRoot.removed).toEqual([...ACCENT_CSS_VARIABLES]);
    expect(fake.dark.removed).toEqual([...ACCENT_CSS_VARIABLES]);
  });

  it('clearing an empty target is harmless', () => {
    const root = recordingTarget();
    clearAccentVariables(root.target);
    expect(root.current.size).toBe(0);
    expect(root.removed).toEqual([...ACCENT_CSS_VARIABLES]);
  });
});

describe('dark Indigo stylesheet token', () => {
  it('uses the AA-safe 64% primary, accent and ring in the .dark block', () => {
    const darkBlock = /\.dark\s*\{([\s\S]*?)\n  \}/.exec(STYLES)?.[1];
    expect(darkBlock, 'Could not find the .dark token block in styles.css').toBeDefined();
    expect(darkBlock).toContain('--primary: 243 82% 64%;');
    expect(darkBlock).toContain('--accent: 243 82% 64%;');
    expect(darkBlock).toContain('--ring: 243 82% 64%;');
    expect(darkBlock).not.toContain('68%');
  });

  it('leaves the light Indigo primary at 59%', () => {
    const rootBlock = /:root\s*\{([\s\S]*?)\n  \}/.exec(STYLES)?.[1];
    expect(rootBlock, 'Could not find the :root token block in styles.css').toBeDefined();
    expect(rootBlock).toContain('--primary: 243 75% 59%;');
  });
});
