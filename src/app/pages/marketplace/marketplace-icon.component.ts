import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type MarketplaceIconName =
  | 'alert'
  | 'arrow-right'
  | 'arrow-up-right'
  | 'bell'
  | 'calendar-check'
  | 'chart'
  | 'check'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'clock'
  | 'cup'
  | 'dots'
  | 'download'
  | 'external'
  | 'eye'
  | 'eye-off'
  | 'grid'
  | 'lock'
  | 'minus'
  | 'moon'
  | 'music'
  | 'note'
  | 'pause'
  | 'pin'
  | 'play'
  | 'plus'
  | 'reset'
  | 'search'
  | 'shield'
  | 'sliders'
  | 'spark'
  | 'store'
  | 'sun'
  | 'target'
  | 'terminal'
  | 'trash'
  | 'window'
  | 'x';

const PATHS: Record<MarketplaceIconName, readonly string[]> = {
  alert: ['M12 3 2.5 20.5h19L12 3Z', 'M12 9v5', 'M12 17.5h.01'],
  'arrow-right': ['M4.5 12h15', 'm14.5 7 5 5-5 5'],
  'arrow-up-right': ['M7 17 17 7', 'M8 7h9v9'],
  bell: [
    'M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z',
    'M10 19a2 2 0 0 0 4 0',
  ],
  'calendar-check': [
    'M4 6h16v14H4z',
    'M8 3v5',
    'M16 3v5',
    'M4 10h16',
    'm9 15 2 2 4-4',
  ],
  chart: ['M4 20V4', 'M4 20h16', 'M8 17v-5', 'M12 17V8', 'M16 17v-8'],
  check: ['m5 12.5 4.5 4.5L19 7'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevron-left': ['m15 6-6 6 6 6'],
  'chevron-right': ['m9 6 6 6-6 6'],
  'chevron-up': ['m6 15 6-6 6 6'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3.2 2'],
  cup: [
    'M5 8h12v5a6 6 0 0 1-12 0V8Z',
    'M17 9h2a3 3 0 0 1 0 6h-2',
    'M8 5V2.5',
    'M12 5V2',
    'M16 5V3',
  ],
  dots: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  download: ['M12 3v12', 'm8 11 4 4 4-4', 'M4 17v3h16v-3'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5H5V6h5'],
  eye: [
    'M2.5 12s3.6-6.5 9.5-6.5S21.5 12 21.5 12 17.9 18.5 12 18.5 2.5 12 2.5 12Z',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ],
  'eye-off': [
    'M3 3l18 18',
    'M10.6 6.1A9.9 9.9 0 0 1 12 6c5.9 0 9.5 6 9.5 6a17 17 0 0 1-3.3 4.1',
    'M6.2 6.6C4 8.3 2.5 12 2.5 12s3.6 6 9.5 6c1.2 0 2.3-.3 3.3-.7',
    'M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ],
  grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  lock: ['M7 10V7a5 5 0 0 1 10 0v3', 'M5 10h14v10H5z'],
  minus: ['M5 12h14'],
  moon: ['M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z'],
  music: [
    'M9 18V5l10-2v13',
    'M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    'M19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  ],
  note: ['M6 3h9l4 4v14H6z', 'M15 3v5h5', 'M9 12h6', 'M9 16h6'],
  pause: ['M9 5v14', 'M15 5v14'],
  pin: ['M9 4h6l-1 7 3 3H7l3-3-1-7Z', 'M12 14v7'],
  play: ['m8 5 11 7-11 7V5Z'],
  plus: ['M12 5v14', 'M5 12h14'],
  reset: ['M4 10a8 8 0 1 1 2.3 6.7', 'M4 4v6h6'],
  search: ['M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z', 'm16.2 16.2 4.3 4.3'],
  shield: [
    'M12 3 5 6v5c0 4.6 3 7.7 7 10 4-2.3 7-5.4 7-10V6l-7-3Z',
  ],
  sliders: [
    'M4 7h9',
    'M17 7h3',
    'M4 17h3',
    'M11 17h9',
    'M15 5v4',
    'M9 15v4',
  ],
  spark: [
    'M12 3.2 14 9l5.8 2-5.8 2-2 5.8-2-5.8L4.2 11 10 9l2-5.8Z',
  ],
  store: [
    'M4 9.5 5.5 4h13L20 9.5',
    'M4 9.5v10.5h16V9.5',
    'M9 20v-6h6v6',
    'M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0',
  ],
  sun: [
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M12 2v2',
    'M12 20v2',
    'M4.9 4.9l1.4 1.4',
    'M17.7 17.7l1.4 1.4',
    'M2 12h2',
    'M20 12h2',
    'M4.9 19.1l1.4-1.4',
    'M17.7 6.3l1.4-1.4',
  ],
  target: [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M12 12h.01',
  ],
  terminal: ['M4 5h16v14H4z', 'm7 9 3 3-3 3', 'M13 15h4'],
  trash: [
    'M4 7h16',
    'M9 7V4h6v3',
    'M6 7l1 14h10l1-14',
    'M10 11v6',
    'M14 11v6',
  ],
  window: ['M3 5h18v14H3z', 'M3 9h18', 'M6 7h.01', 'M9 7h.01'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
};

@Component({
  selector: 'app-mp-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 items-center justify-center' },
  template: `
    <svg
      class="size-full"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @for (path of paths[name()]; track path) {
        <path [attr.d]="path" />
      }
    </svg>
  `,
})
export class MarketplaceIconComponent {
  readonly name = input.required<MarketplaceIconName>();
  protected readonly paths = PATHS;
}
