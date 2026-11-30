import { describe, expect, it } from 'vitest';
import { DROPLETS } from '../../droplets/droplet-registry.service';
import {
  ACCENT_CONTRAST,
  DROPLET_ICONS,
  DROPLET_STATUS,
  accentContrast,
  formatAddedDate,
  formatCount,
  notchRow,
} from './marketplace.shared';

describe('marketplace shared helpers', () => {
  it('pads the catalog and installed counts to two digits', () => {
    expect(formatCount(0)).toBe('00');
    expect(formatCount(9)).toBe('09');
    expect(formatCount(12)).toBe('12');
  });

  it('formats the added date the way the detail dialog shows it', () => {
    expect(formatAddedDate('2026-11-26')).toBe('Nov 26, 2026');
    expect(formatAddedDate('2025-01-01')).toBe('Jan 1, 2025');
    expect(formatAddedDate('not-a-date')).toBe('Unknown');
  });

  it('has a preview icon and status for every droplet preview', () => {
    for (const def of DROPLETS) {
      const row = notchRow(def);
      expect(row.id).toBe(def.id);
      expect(row.icon).toBe(DROPLET_ICONS[def.preview]);
      expect(row.icon.length).toBeGreaterThan(0);
      expect(row.status).toBe(DROPLET_STATUS[def.preview]);
      expect(row.hue.length).toBeGreaterThan(0);
    }
  });

  it('keeps the contract contrast values for all six accent packs', () => {
    expect(ACCENT_CONTRAST).toEqual({
      indigo: { light: 6.18, dark: 5.1 },
      emerald: { light: 5.0, dark: 8.65 },
      amber: { light: 7.15, dark: 9.45 },
      rose: { light: 5.58, dark: 4.51 },
      ocean: { light: 4.76, dark: 7.14 },
      orchid: { light: 6.36, dark: 4.77 },
    });
    expect(accentContrast('indigo')).toEqual({ light: 6.18, dark: 5.1 });
    expect(accentContrast('unknown')).toEqual({ light: 6.18, dark: 5.1 });
  });

  it('every contrast pair meets AA for the text sizes used', () => {
    for (const [id, pair] of Object.entries(ACCENT_CONTRAST)) {
      expect(pair.light, `${id} light`).toBeGreaterThanOrEqual(4.5);
      expect(pair.dark, `${id} dark`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
