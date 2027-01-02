import { useState } from 'react';
import { LabeledGroup } from '@/components/labeled-group';
import { ToolListRow } from '@/components/tool-list-row';
import { shareUnreadableRecords } from '@/lib/film-log-share';
import { getUnreadableRecords } from '@/lib/film-log-storage';
import { unreadableNote } from '@/lib/film-log-unreadable';

/** Settings: how many film log records could not be read, and a way to get
 * them out of the app. Nothing at all when there are none. */
export function UnreadableRecordsGroup() {
  const [note] = useState(() => unreadableNote(getUnreadableRecords()));
  if (note === null) return null;
  return (
    <LabeledGroup title="Unreadable records" footer={note}>
      <ToolListRow
        key="unreadable"
        label="Share unreadable records"
        target="action"
        onPress={() => void shareUnreadableRecords()}
      />
    </LabeledGroup>
  );
}
