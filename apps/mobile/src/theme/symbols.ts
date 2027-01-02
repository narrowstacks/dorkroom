import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

/** An SF Symbol's twin on Android: a Material Symbols name and its glyph. */
interface MaterialSymbol {
  md: AndroidSymbol;
  /** The name's code point in the Material Symbols font (test-checked). */
  glyph: number;
  /** Turned a quarter, for a symbol Material only draws the other way. */
  quarterTurn?: boolean;
}

/**
 * Every symbol the app draws, by its SF Symbols name, with what Android draws
 * instead. `AppSymbol`, the header buttons and the menus take only these
 * names, so a symbol with no Android twin is a type error rather than an
 * empty space on the phone.
 */
export const SYMBOLS = {
  'a.circle': { md: 'motion_photos_auto', glyph: 0xf03a },
  'arrow.counterclockwise': { md: 'restart_alt', glyph: 0xf053 },
  'arrow.left.and.right.righttriangle.left.righttriangle.right': {
    md: 'flip',
    glyph: 0xe3e8,
  },
  'arrow.left.arrow.right': { md: 'swap_horiz', glyph: 0xe8d4 },
  'arrow.up.and.down.righttriangle.up.righttriangle.down': {
    md: 'flip',
    glyph: 0xe3e8,
    quarterTurn: true,
  },
  'arrow.up.right.square': { md: 'open_in_new', glyph: 0xe89e },
  'arrow.uturn.backward': { md: 'undo', glyph: 0xe166 },
  // The film log and its rolls: a log book, never a film strip.
  book: { md: 'menu_book', glyph: 0xea19 },
  'book.fill': { md: 'menu_book', glyph: 0xea19 },
  camera: { md: 'photo_camera', glyph: 0xe412 },
  'camera.metering.center.weighted': { md: 'center_focus_weak', glyph: 0xe3b5 },
  checkmark: { md: 'check', glyph: 0xe5ca },
  'checkmark.circle.fill': { md: 'check_circle', glyph: 0xe86c },
  'chevron.down': { md: 'keyboard_arrow_down', glyph: 0xe313 },
  'chevron.right': { md: 'chevron_right', glyph: 0xe5cc },
  'chevron.up': { md: 'keyboard_arrow_up', glyph: 0xe316 },
  circle: { md: 'radio_button_unchecked', glyph: 0xe836 },
  'circle.inset.filled': { md: 'radio_button_checked', glyph: 0xe837 },
  'circle.lefthalf.filled': { md: 'contrast', glyph: 0xeb37 },
  clock: { md: 'schedule', glyph: 0xe8b5 },
  crop: { md: 'crop', glyph: 0xe3be },
  ellipsis: { md: 'more_vert', glyph: 0xe5d4 },
  eyedropper: { md: 'colorize', glyph: 0xe3b8 },
  'eyedropper.halffull': { md: 'colorize', glyph: 0xe3b8 },
  flask: { md: 'science', glyph: 0xea4b },
  // Apple's icon name, written as the string it is.
  ['gearshape']: { md: 'settings', glyph: 0xe8b8 },
  hourglass: { md: 'hourglass_empty', glyph: 0xe88b },
  'info.circle': { md: 'info', glyph: 0xe88e },
  location: { md: 'my_location', glyph: 0xe55c },
  'location.fill': { md: 'my_location', glyph: 0xe55c },
  'lock.fill': { md: 'lock', glyph: 0xe897 },
  'lock.open.fill': { md: 'lock_open', glyph: 0xe898 },
  magnifyingglass: { md: 'search', glyph: 0xe8b6 },
  map: { md: 'map', glyph: 0xe55b },
  mappin: { md: 'location_on', glyph: 0xe0c8 },
  'minus.circle': { md: 'do_not_disturb_on', glyph: 0xe644 },
  'pause.fill': { md: 'pause', glyph: 0xe034 },
  pencil: { md: 'edit', glyph: 0xe3c9 },
  photo: { md: 'image', glyph: 0xe3f4 },
  'photo.badge.plus': { md: 'add_photo_alternate', glyph: 0xe43e },
  'photo.on.rectangle': { md: 'photo_library', glyph: 0xe413 },
  'play.fill': { md: 'play_arrow', glyph: 0xe037 },
  plus: { md: 'add', glyph: 0xe145 },
  'plus.circle': { md: 'add_circle', glyph: 0xe147 },
  'rotate.left': { md: 'rotate_left', glyph: 0xe419 },
  'rotate.right': { md: 'rotate_right', glyph: 0xe41a },
  scope: { md: 'target', glyph: 0xe719 },
  'square.and.arrow.down': { md: 'download', glyph: 0xf090 },
  'square.and.arrow.up': { md: 'share', glyph: 0xe80d },
  star: { md: 'star', glyph: 0xe838 },
  'star.slash': { md: 'star_half', glyph: 0xe839 },
  tablecells: { md: 'table', glyph: 0xf191 },
  timer: { md: 'timer', glyph: 0xe425 },
  trash: { md: 'delete', glyph: 0xe872 },
  'wand.and.stars': { md: 'auto_fix_high', glyph: 0xe663 },
  xmark: { md: 'close', glyph: 0xe5cd },
} as const satisfies Partial<Record<SFSymbol, MaterialSymbol>>;

/** The SF Symbols names the app may use; each has a Material twin. */
export type AppSymbolName = keyof typeof SYMBOLS;

export function materialSymbol(name: AppSymbolName): MaterialSymbol {
  return SYMBOLS[name];
}
