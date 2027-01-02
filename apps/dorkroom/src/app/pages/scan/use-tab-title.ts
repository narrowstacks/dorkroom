import { useEffect } from 'react';

/** Shows `text` as the tab's title while there is some, then puts the title
 *  back, unless another page has set its own by then. */
export function useTabTitle(text: string | null) {
  useEffect(() => {
    if (text === null) return;
    const before = document.title;
    document.title = text;
    return () => {
      if (document.title === text) document.title = before;
    };
  }, [text]);
}
