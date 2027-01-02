/** The film log list's header actions. */
export interface FilmLogHeaderItemsProps {
  hasRolls: boolean;
  onNewRoll: () => void;
}

/** A roll page's header actions. */
export interface RollHeaderItemsProps {
  rollId: string;
  hasFrames: boolean;
  located: boolean;
  onDelete: () => void;
}
