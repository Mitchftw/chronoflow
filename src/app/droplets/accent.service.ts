import { Injectable, effect, inject } from '@angular/core';
import { SettingsService } from '../services/settings.service';
import {
  DEFAULT_ACCENT_ID,
  DropletRegistryService,
  type AccentPackDef,
  type AccentPalette,
} from './droplet-registry.service';

/** CSS custom properties an accent pack overrides. */
export const ACCENT_CSS_VARIABLES = [
  '--primary',
  '--primary-foreground',
  '--accent',
  '--accent-foreground',
  '--ring',
] as const;

/**
 * Map a pack and theme to the CSS variables `styles.css` consumes. Values stay
 * as bare HSL channels because every token is wrapped in `hsl(...)`.
 */
export function accentVariables(
  pack: AccentPackDef,
  theme: 'light' | 'dark',
): Record<(typeof ACCENT_CSS_VARIABLES)[number], string> {
  const palette: AccentPalette = theme === 'dark' ? pack.dark : pack.light;
  return {
    '--primary': palette.primary,
    '--primary-foreground': palette.primaryForeground,
    '--accent': palette.accent,
    '--accent-foreground': palette.accentForeground,
    '--ring': palette.ring,
  };
}

/** Minimal element shape needed to apply the variables. */
export interface AccentVariableTarget {
  style: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): void;
  };
}

/** The part of a document the accent needs to reach. */
export interface AccentDocumentTarget {
  documentElement: AccentVariableTarget;
  querySelector(selector: string): AccentVariableTarget | null;
}

/** Remove every accent override so the stylesheet's own tokens win. */
export function clearAccentVariables(target: AccentVariableTarget): void {
  for (const name of ACCENT_CSS_VARIABLES) {
    target.style.removeProperty(name);
  }
}

/** Write the pack's variables onto an element (pure, for tests). */
export function applyAccentVariables(
  root: AccentVariableTarget,
  pack: AccentPackDef,
  theme: 'light' | 'dark',
): void {
  const variables = accentVariables(pack, theme);
  for (const name of ACCENT_CSS_VARIABLES) {
    root.style.setProperty(name, variables[name]);
  }
}

/**
 * Apply a pack to every scope that can win the token cascade.
 *
 * `:root` alone is not enough in dark mode: `<app-root>` also carries `.dark`,
 * so the dark token block re-declares these variables there and overrides the
 * values inherited from the root. Write the pack to the root and to the themed
 * `<app-root>` host (and any other `.dark` scope). Indigo is the stylesheet
 * default, so selecting it removes the inline overrides instead of copying the
 * base values; that keeps the light and dark Indigo tokens authoritative and
 * makes switching back to Indigo a clean reset.
 */
export function applyAccentToDocument(
  doc: AccentDocumentTarget,
  pack: AccentPackDef,
  theme: 'light' | 'dark',
): void {
  const scopes = new Set<AccentVariableTarget>([doc.documentElement]);
  const appRoot = doc.querySelector('app-root');
  const darkScope = doc.querySelector('.dark');
  if (appRoot) scopes.add(appRoot);
  if (darkScope) scopes.add(darkScope);

  for (const scope of scopes) {
    if (pack.id === DEFAULT_ACCENT_ID) {
      clearAccentVariables(scope);
    } else {
      applyAccentVariables(scope, pack, theme);
    }
  }
}

/**
 * Applies the active accent pack to the root and themed document scopes.
 * Root-provided and instantiated once per window (AppComponent); the effect
 * re-runs whenever the pack or the resolved light/dark theme changes, so theme
 * switches and cross-window settings refreshes keep every window in sync.
 */
@Injectable({ providedIn: 'root' })
export class AccentService {
  private settings = inject(SettingsService);
  private registry = inject(DropletRegistryService);

  constructor() {
    effect(() => {
      const pack = this.registry.activeAccent();
      const theme = this.settings.resolvedTheme();
      if (typeof document === 'undefined') return;
      applyAccentToDocument(document, pack, theme);
    });
  }
}
