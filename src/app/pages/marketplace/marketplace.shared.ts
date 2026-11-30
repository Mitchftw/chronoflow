import type {
  DropletDef,
  DropletPreview,
} from '../../droplets/droplet-registry.service';
import type { MarketplaceIconName } from './marketplace-icon.component';

export interface NotchRow {
  id: string;
  name: string;
  status: string;
  icon: MarketplaceIconName;
  hue: string;
}

/** Preview accent per add-on, matching the approved marketplace mockup. */
export const DROPLET_HUES: Record<DropletPreview, string> = {
  timer: '243 75% 59%',
  media: '330 72% 58%',
  agents: '160 72% 40%',
  focus: '255 80% 62%',
  today: '199 89% 42%',
  scratchpad: '38 92% 50%',
  breaks: '174 70% 38%',
  week: '217 84% 56%',
  pinned: '24 90% 54%',
};

export const DROPLET_ICONS: Record<DropletPreview, MarketplaceIconName> = {
  timer: 'clock',
  media: 'music',
  agents: 'terminal',
  focus: 'target',
  today: 'calendar-check',
  scratchpad: 'note',
  breaks: 'cup',
  week: 'chart',
  pinned: 'pin',
};

/** Demo runtime copy for the mini notch. Preview state, not product claims. */
export const DROPLET_STATUS: Record<DropletPreview, string> = {
  timer: 'Core add-on',
  media: 'Now playing',
  agents: '2 sessions',
  focus: '2 today',
  today: '5h 12m today',
  scratchpad: 'Autosaved',
  breaks: 'Next in 12 min',
  week: '32h 15m',
  pinned: '3 issues',
};

/**
 * Contract contrast values (light / dark) for primary text on the primary
 * colour. Shown verbatim in the Appearance view.
 */
export const ACCENT_CONTRAST: Record<
  string,
  { light: number; dark: number }
> = {
  indigo: { light: 6.18, dark: 5.1 },
  emerald: { light: 5.0, dark: 8.65 },
  amber: { light: 7.15, dark: 9.45 },
  rose: { light: 5.58, dark: 4.51 },
  ocean: { light: 4.76, dark: 7.14 },
  orchid: { light: 6.36, dark: 4.77 },
};

export function notchRow(def: DropletDef, status?: string): NotchRow {
  return {
    id: def.id,
    name: def.name,
    status: status ?? DROPLET_STATUS[def.preview],
    icon: DROPLET_ICONS[def.preview],
    hue: DROPLET_HUES[def.preview],
  };
}

export function formatCount(value: number): string {
  return value.toString().padStart(2, '0');
}

export function formatAddedDate(iso: string): string {
  const parsed = Date.parse(`${iso}T12:00:00`);
  if (!Number.isFinite(parsed)) return 'Unknown';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(parsed));
}

export function accentContrast(id: string): { light: number; dark: number } {
  return ACCENT_CONTRAST[id] ?? ACCENT_CONTRAST['indigo']!;
}
