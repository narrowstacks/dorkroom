import { describe, expect, it } from 'vitest';
import {
  SHEET_TOP_GAP,
  sheetBottomPadding,
  sheetMaxHeight,
} from './bottom-sheet-layout';

describe('sheetMaxHeight', () => {
  it.each([
    ['iPhone 17, keyboard up', 874, 62, 336],
    ['iPhone 17, no keyboard', 874, 62, 0],
    ['iPhone SE, keyboard up', 667, 20, 260],
  ])(
    'keeps the title below the status bar: %s',
    (_name, windowHeight, topInset, keyboardHeight) => {
      const height = sheetMaxHeight({ windowHeight, topInset, keyboardHeight });
      // The sheet sits on the keyboard, so this is where its top edge lands.
      const top = windowHeight - keyboardHeight - height;
      expect(top).toBe(topInset + SHEET_TOP_GAP);
    }
  );
});

describe('sheetBottomPadding', () => {
  it('clears the home indicator with no keyboard', () => {
    expect(sheetBottomPadding(34, 0)).toBe(50);
  });

  it('does not add the home indicator on top of the keyboard', () => {
    expect(sheetBottomPadding(34, 336)).toBe(16);
  });
});
