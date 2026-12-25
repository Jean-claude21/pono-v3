/** Where each station of the factory stands (spec 056): one set, two drawings, wide and tall. */
export const SOURCES = ['word', 'plan', 'issue', 'crash', 'figure'] as const;
export type Source = (typeof SOURCES)[number];
export type Box = readonly [x: number, y: number, w: number, h: number];
export interface Line {
  d: string;
  arrow?: boolean;
  back?: boolean;
  source?: Source;
}
export type Word = 'done' | 'fix' | 'again';
export interface Layout {
  tall: boolean;
  w: number;
  h: number;
  group: Box;
  at: Record<string, Box>;
  lines: Line[];
  words: { x: number; y: number; word: Word; anchor: 'start' | 'end' }[];
}

const arrow = (d: string): Line => ({ d, arrow: true });
const back = (d: string): Line => ({ d, arrow: true, back: true });

/** The work enters the checks on the right, under the build, and leaves on the left. */
export function wide(checks: readonly string[]): Layout {
  const each = (464 - 2 * (checks.length - 1)) / checks.length;
  return {
    tall: false,
    w: 1100,
    h: 520,
    group: [604, 340, 496, 150],
    at: {
      ...Object.fromEntries(SOURCES.map((s, i): [string, Box] => [s, [0, 22 + i * 60, 184, 48]])),
      sort: [264, 116, 124, 100],
      spec: [446, 116, 150, 100],
      yes_plan: [648, 122, 88, 88],
      build: [800, 100, 300, 132],
      ...Object.fromEntries(
        checks.map((c, i): [string, Box] => [c, [1084 - (each + 2) * (i + 1) + 2, 390, each, 84]]),
      ),
      test: [414, 360, 144, 100],
      yes_live: [300, 366, 88, 88],
      online: [140, 360, 134, 100],
      measure: [0, 360, 114, 100],
    },
    lines: [
      ...SOURCES.map((source, i) => ({ d: `M184 ${46 + i * 60} H224 V166`, source })),
      arrow('M224 166 H262'),
      arrow('M388 166 H444'),
      arrow('M596 166 H646'),
      arrow('M736 166 H798'),
      arrow('M900 232 V338'),
      back('M1010 340 V234'),
      arrow('M604 410 H560'),
      arrow('M414 410 H390'),
      arrow('M300 410 H276'),
      arrow('M140 410 H116'),
      arrow('M57 360 V312'),
    ],
    words: [
      { x: 892, y: 290, word: 'done', anchor: 'end' },
      { x: 1018, y: 290, word: 'fix', anchor: 'start' },
      { x: 70, y: 340, word: 'again', anchor: 'start' },
    ],
  };
}

/** On a phone, the same road from top to bottom. */
export function tall(checks: readonly string[]): Layout {
  return {
    tall: true,
    w: 358,
    h: 1240,
    group: [30, 640, 328, 196],
    at: {
      ...Object.fromEntries(
        SOURCES.map((s, i): [string, Box] => [
          s,
          [i % 2 ? 184 : 0, Math.floor(i / 2) * 58, 174, 48],
        ]),
      ),
      sort: [94, 200, 170, 64],
      spec: [94, 296, 170, 64],
      yes_plan: [135, 392, 88, 88],
      build: [44, 512, 270, 92],
      ...Object.fromEntries(
        checks.map((c, i): [string, Box] => [
          c,
          [40 + (i % 3) * 105, 684 + Math.floor(i / 3) * 74, 99, 66],
        ]),
      ),
      test: [94, 872, 170, 64],
      yes_live: [135, 968, 88, 88],
      online: [94, 1088, 170, 64],
      measure: [94, 1176, 170, 64],
    },
    lines: [
      arrow('M179 172 V198'),
      arrow('M179 264 V294'),
      arrow('M179 360 V390'),
      arrow('M179 480 V510'),
      arrow('M150 604 V638'),
      back('M224 640 V606'),
      arrow('M179 836 V870'),
      arrow('M179 936 V966'),
      arrow('M179 1056 V1086'),
      arrow('M179 1152 V1174'),
      arrow('M94 1208 H14 V166'),
    ],
    words: [
      { x: 142, y: 626, word: 'done', anchor: 'end' },
      { x: 232, y: 626, word: 'fix', anchor: 'start' },
      { x: 22, y: 1000, word: 'again', anchor: 'start' },
    ],
  };
}
