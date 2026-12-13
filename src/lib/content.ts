export const TEXTURE_URLS = {
  artwork1:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/52662a02-cd65-46d8-b5f9-ae00184f2b1b.png',
  artwork2:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/554b4715-6e43-4729-a4ca-0a59aeab6726.png',
  artwork3:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/46f28bf3-edb0-41b7-b411-2a91fcfba791.png',
  artwork4:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/b836774d-2f32-4bd5-8e04-315742f844d6.png',
} as const;

export type ArtworkKey = keyof typeof TEXTURE_URLS;

// Label order by disc index 0-4: artwork 1, artwork 3, artwork 2, artwork 1, artwork 2
export const DISC_ARTWORK_ORDER: readonly ArtworkKey[] = [
  'artwork1',
  'artwork3',
  'artwork2',
  'artwork1',
  'artwork2',
];

export const ROOM_NAMES = ['Foyer', 'Chamber', 'Hall', 'Cellar', 'Attic'] as const;

export const HERO_SOURCE_TEXT =
  'Fable opens five rooms. A collected edition of bedroom recordings, club sessions and unheard pieces, pressed on five compact discs. Foyer, Chamber, Hall, Cellar, Attic. The final two rooms preserve complete, previously unreleased sets. Play in order.';

export type BookletTabId = 'tracks' | 'notes' | 'credits';

export interface BookletTab {
  id: BookletTabId;
  label: string;
  text: string;
  fieldText: string;
}

export const BOOKLET_TABS: readonly BookletTab[] = [
  {
    id: 'tracks',
    label: 'Tracks',
    text: '01 FOYER — Home recordings / 02 CHAMBER — Studio pieces / 03 HALL — Club sessions / 04 CELLAR — Unreleased club set / 05 ATTIC — Unreleased home set',
    fieldText:
      '01 FOYER — Home recordings / 02 CHAMBER — Studio pieces / 03 HALL — Club sessions / 04 CELLAR — Unreleased club set / 05 ATTIC — Unreleased home set',
  },
  {
    id: 'notes',
    label: 'Notes',
    text: 'Five Rooms follows Fable from home recordings into the club. Each disc holds a different room; the final two preserve complete, previously unreleased sets.',
    fieldText:
      'Five Rooms follows Fable from home recordings into the club. Each disc holds a different room; the final two preserve complete, previously unreleased sets.',
  },
  {
    id: 'credits',
    label: 'Credits',
    text: 'Music and production / Fable\nCollection / Five Rooms\nFormat / Five compact discs\nBonus material / Two unreleased sets',
    fieldText:
      'Music and production / Fable · Collection / Five Rooms · Format / Five compact discs · Bonus material / Two unreleased sets',
  },
];

export interface StatCardItem {
  id: string;
  value: string;
  animateCount?: number;
  caption: string;
}

export const STAT_CARDS: readonly StatCardItem[] = [
  {
    id: 'discs',
    value: '05',
    animateCount: 5,
    caption: 'Compact discs in\nthe complete edition',
  },
  {
    id: 'artist',
    value: '1',
    caption: 'Electronic artist\nbehind all five rooms',
  },
  {
    id: 'sets',
    value: '2',
    caption: 'Unreleased live sets:\nhome studio, club room',
  },
];

export interface SpecRowItem {
  label: string;
  value: string;
  copyValue?: string;
}

export const SPEC_TABLE_TOP: readonly SpecRowItem[] = [
  {
    label: 'Edition ID',
    value: 'fable-five-rooms',
    copyValue: 'fable-five-rooms',
  },
  {
    label: 'Format',
    value: '5CD',
  },
  {
    label: 'Type',
    value: 'Collector edition',
  },
];

export const SPEC_TABLE_BOTTOM: readonly SpecRowItem[] = [
  {
    label: 'Contents',
    value: 'Home recordings, club sessions and studio works',
  },
  {
    label: 'Bonus sets',
    value: 'Two unreleased electronic sessions',
  },
  {
    label: 'Presented in',
    value: 'Five CDs in one transparent case',
  },
];

export interface LedeToken {
  type: 'word' | 'note' | 'rule';
  text?: string;
  lines?: [string, string];
  arrow?: boolean;
}

export const ABOUT_LEDE_TOKENS: readonly LedeToken[] = [
  { type: 'word', text: 'Fable' },
  { type: 'word', text: 'opens' },
  { type: 'word', text: 'five' },
  { type: 'word', text: 'rooms' },
  { type: 'note', lines: ['SET', '(5 CDS)'] },
  { type: 'rule', arrow: true },
  { type: 'word', text: 'a' },
  { type: 'word', text: 'collected' },
  { type: 'word', text: 'edition' },
  { type: 'word', text: 'of' },
  { type: 'word', text: 'bedroom' },
  { type: 'word', text: 'recordings,' },
  { type: 'word', text: 'club' },
  { type: 'word', text: 'sessions' },
  { type: 'word', text: 'and' },
  { type: 'word', text: 'unheard' },
  { type: 'word', text: 'pieces,' },
  { type: 'word', text: 'pressed' },
  { type: 'word', text: 'on' },
  { type: 'word', text: 'five' },
  { type: 'word', text: 'compact' },
  { type: 'word', text: 'discs' },
  { type: 'note', lines: ['EDITION', '(FULL)'] },
  { type: 'rule', arrow: false },
  { type: 'word', text: 'play' },
  { type: 'word', text: 'in' },
  { type: 'word', text: 'order.' },
];
