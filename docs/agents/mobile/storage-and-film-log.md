# Mobile: persistence and the film log

- Storage is synchronous MMKV. Shared calculators persist through
  `PersistenceStorageProvider` with `calculatorStorage` (`src/lib/mmkv-storage.ts`,
  the `dorkroom-mobile` instance). Other shared hooks use
  `globalThis.localStorage`, an MMKV shim installed in `app/_layout.tsx` by
  `installLocalStorage()`. That call must stay first, before anything reads
  persisted state, and the instance id must not change, or saved state is lost.
  The exposure, reciprocity and resize screens use string-state hooks that do not
  persist (#427 tracks unifying them).
- Mobile-only stores use `createMMKV({ id })` with a named id. Pull defaults from
  `@dorkroom/logic` constants and guard reads with `Number.isFinite`.
- A frame never stores an ISO: the roll's EI is its ISO. A logged reading's ISO is
  shown, not saved.
- The film log is user data with no server copy, so a parse failure must
  degrade, never throw. Records are parsed one by one with Zod
  (`stored-collection.ts`), and a roll's frames one by one too
  (`shotsSchema`): a bad one is skipped and quarantined on the next write to it.
  A write matches records by id against what is stored: an unchanged record goes
  back exactly as it was, a changed one keeps keys the schema does not list and
  has its unreadable values copied to the quarantine first. Never change a
  parsed record in place: reads are cached and shared, so the change would look
  like no change and not be written. A repeated id gets a fresh, stable one on
  read (`fresh-ids.ts`). Settings offers the unreadable records to share
  (`film-log-unreadable.ts`). The types are `z.infer` of `src/schemas/film-log.schema.ts`; add a field
  to the schema only, because Zod strips unlisted keys and a field on a
  hand-written type is erased on the next read.
- Film log schema changes are additive and optional, with a hydration test that
  proves old data parses unchanged. Never add a value to an existing enum: an
  older build would fail and quarantine that record. (That is why the roll
  lifecycle maps In camera / Shot / Developed onto `active` / `finished` /
  `developed` and "Printing" is not a status.) Give a new sub-object
  `.optional().catch(undefined)` so a malformed one costs only itself. Builds
  up to 2026.10.30 strip unknown fields on their next write to that whole
  collection; later ones keep them.
- The film log and timer preset stores carry a `schemaVersion`
  (`src/lib/schema-version.ts`), checked when the storage module loads, before
  any hook reads. An additive, optional change needs no bump. A change old data
  cannot satisfy appends one step to `MIGRATIONS` (never edit a shipped one, and
  make it safe to run twice: a crash before the stamp repeats it). A bump makes
  every older build open the store read-only, so bump only when you must.
- A store from a newer version is read-only: `writeCollection` drops the write.
  Anything else a film log action does (deleting a photo file, reporting
  success, writing the store directly) must check `isFilmLogReadOnly()` first.
  An action the user took calls `blockedByNewerFilmLog()`, which also says why,
  and leaves its form open. Delete photo files through `deleteUnusedPhotos`,
  after the write: frames can share a file.
  A new collection goes in `KEYS` and in `SCHEMAS` in
  `src/lib/film-log-collections.ts`, which also puts it in backups; the compiler
  then asks for its merge rule (`backup/import-plan.ts`) and label
  (`backup/backup-text.ts`).
- Stored sub-objects that may gain keys (`FilmRoll.development`,
  `Shot.location`) are `z.looseObject` with per-field `.catch(undefined)`. Their
  stored types have an index signature, so build them through the strict field
  types (`RollDevelopmentFields`, `ShotLocationFields`) so a misspelled key does
  not compile.
- Roll status changes go through `film-log-storage.ts` (`markRollShot`,
  `markRollDevelopedByHand`, `markRollDeveloped`; only the last replaces a
  development record) and return whether anything changed. The roll form writes
  status fields only when its status control changed, and never `finishedAt` or
  `development` from its own copy, so a form left open cannot undo a change made
  from another tab. No status change deletes a development record.
- Backup and restore (#533) live in `src/lib/backup/`, in layers: `zip.ts` (the
  container, streamed one chunk at a time), `backup-format.ts` (what a file holds
  and reading one), `import-plan.ts` (what a restore would do, and the write),
  `backup-run.ts` (the steps, over `ports.ts`), `device.ts` (the phone, native and
  so not unit tested). The first four are pure and tested with folders in memory.
  Rules that must hold:
  - A backup carries records as stored, unknown fields and quarantined text
    included, so a field added later needs no backup change. A new reference to
    another record, or a new file beside the store, does: remap it in
    `import-plan.ts`, and say so on the Back up screen if it is left out.
  - A restore changes the store only through `commitTogether` (`journal.ts`). It
    writes all new values under `pendingCommit` first, and `openFilmLog` finishes
    that write at the next launch before anything reads the log. Never read or
    write a collection before `openFilmLog`, and never drop that key.
  - A commit that throws has changed nothing, unless `hasPendingCommit` is then
    true: on a full disk it could neither finish nor go back, and the next launch
    finishes it. Until then keep everything it needs (photos, safety copy, the
    `restore-in-progress.json` note); the store is read-only, and
    `isRestoreUnfinished()` tells that apart from a newer version's log.
    `cleanUpInterruptedRestore` then does the steps after the commit.
  - Merging two versions of a roll takes its fields from the later `updatedAt` and
    the frames of both, by id. Entries of `shots` the app cannot read stay in
    place: map over `roll.shots`, and use `shotsOf` only to count or look up.
  - Before the write, the old log goes to `film-log-safety/` in documents, and
    photos only it uses stay on disk until Undo, the next restore, or 30 days.
    So a photo file no frame uses is not always an orphan: a cleanup must keep
    the ones the safety copy lists.
  - Raise `BACKUP_FORMAT_VERSION` only when an older app would misread the file: it
    refuses a newer format or `schemaVersion`. A newer app version alone is only
    a warning.
  - `film-log-export.ts` is the text that "Export all data" shared. Restore still
    reads it, so the writer stays for the tests.
- Gear: `lensesForCamera` (`src/lib/camera-lenses.ts`) is the only rule for which
  lenses a frame may use; every frame lens name goes through `frameLensName`; every
  camera name through `cameraDisplayName`, and the camera of a roll through
  `rollCameraName`. Deleting a camera or lens first writes its name on the rolls
  and frames that used it (`deletedCameraName`, `deletedLensName`), which those
  two functions read when the record is gone. A fixed lens is not a saved `Lens`: the
  frame stores a `fixedLensName` snapshot (not `lensName`, because the JSON export
  already writes a derived `lensName` that an import must not read back). Brands
  are stored as display text, never ids. The gear picker's `Add "..."` writes
  nothing until the form saves, so Cancel leaves nothing behind. Catalog aliases
  are mount names, never a lens line that spans mounts, and no bare "M39" (it is
  two mounts).
- Server data uses TanStack Query. Only the catalogue (films, developers,
  combinations: `CATALOGUE_QUERY_KEYS`) is persisted to MMKV, and it never
  expires: `maxAge` and `gcTime` are both `Infinity`. Keep `gcTime` infinite, not
  just long: a list collected from memory is erased from disk on the next save,
  and a finite value over about 24 days overflows `setTimeout` and collects at
  once. A saved catalogue is dropped only when `CATALOGUE_BUSTER`
  (`src/providers/catalogue-shape.ts`) changes. The compiler makes you update it
  when an API row type changes; raise its `REVISION` by hand when a field keeps
  its type but changes meaning. Never put the app version in it, or every update
  empties the offline catalogue.
- After a failed refetch a query has `status: 'error'` and its old data. Test
  `data` or `isLoadingError` before showing a failure, never `isError` or
  `isSuccess`.
- `@dorkroom/logic`'s `searchHome` cannot see the film log (mobile-only MMKV), so
  Home searches it separately (`matchFilmLog`).
- Modules that subscribe at load and keep state across Fast Refresh park it on
  `globalThis` (`__dorkroomDevelopmentSession`, `__dorkroomWidgets`, the Live
  Activity controller) so a refresh does not add a second subscription.
