import type { Tool } from '@/lib/tools';

export interface ToolTileProps {
  tool: Tool;
  /** The tool's last result, or its blurb. */
  secondary: string;
  /** Exact width; the grid sets it so tiles never size to their text. A wide
   * tile ignores it and fills the row. */
  width: number;
  /** The last tile of an odd grid: spans both columns, icon at the left. */
  wide?: boolean;
  /** The tool is a favorite: a small star, and the menu offers Remove. */
  favorite: boolean;
  /** Favorites are full, so Add is offered disabled. */
  favoritesFull: boolean;
  onToggleFavorite: () => void;
}
