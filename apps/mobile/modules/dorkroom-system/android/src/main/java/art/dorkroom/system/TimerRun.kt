package art.dorkroom.system

import org.json.JSONArray
import org.json.JSONObject

internal data class RunStage(
  val name: String,
  /** Milliseconds from the start of the run. */
  val startMs: Long,
  val endMs: Long,
  /** What the stage asks for ("Agitate: ..."), or null. */
  val note: String?
)

internal data class RunCue(
  /** Milliseconds from the start of the run. */
  val atMs: Long,
  val isStageEnd: Boolean,
  val title: String,
  val body: String
)

internal enum class RunStatus(val key: String) {
  RUNNING("running"),
  PAUSED("paused"),
  COMPLETED("completed");

  companion object {
    fun of(key: String): RunStatus = entries.first { it.key == key }
  }
}

/**
 * One Process Timer run as the app described it, with the one number that
 * moves: how far into the run it is. While running that is the wall clock minus
 * `startedAtMs`; paused it is `positionMs`. Every stage and cue is an offset
 * from the start of the run, so pausing and skipping only move that number.
 * Pure: the caller passes the time in.
 */
internal data class TimerRun(
  val runId: String,
  val title: String,
  val url: String,
  val status: RunStatus,
  val startedAtMs: Long,
  val positionMs: Long,
  /** Cues up to this offset have been announced, or were passed in the app. */
  val handledMs: Long,
  /** The user swiped the notification away: leave it away for this run. */
  val hidden: Boolean,
  val finishedAtMs: Long,
  val stages: List<RunStage>,
  val cues: List<RunCue>,
  /** The app's own state for the run, returned to it untouched. */
  val restore: String
) {
  val durationMs: Long
    get() = stages.lastOrNull()?.endMs ?: 0L

  fun positionAt(nowMs: Long): Long = when (status) {
    RunStatus.RUNNING -> (nowMs - startedAtMs).coerceIn(0L, durationMs)
    RunStatus.PAUSED -> positionMs.coerceIn(0L, durationMs)
    RunStatus.COMPLETED -> durationMs
  }

  /** The stage at an offset: the first that ends after it, so a 0 s stage is never it. */
  fun stageIndexAt(position: Long): Int {
    val index = stages.indexOfFirst { it.endMs > position }
    return if (index >= 0) index else stages.lastIndex
  }

  /** The next stage that takes time, or null on the last one. */
  fun nextStage(index: Int): RunStage? =
    stages.drop(index + 1).firstOrNull { it.endMs > it.startMs }

  fun pause(nowMs: Long): TimerRun {
    if (status != RunStatus.RUNNING) return this
    val position = positionAt(nowMs)
    return if (position >= durationMs) {
      complete(startedAtMs + durationMs)
    } else {
      copy(status = RunStatus.PAUSED, positionMs = position, handledMs = position)
    }
  }

  fun resume(nowMs: Long): TimerRun {
    if (status != RunStatus.PAUSED) return this
    return copy(
      status = RunStatus.RUNNING,
      startedAtMs = nowMs - positionMs,
      handledMs = positionMs
    )
  }

  /** To the start of the next stage, staying paused or running; past the last one, done. */
  fun skip(nowMs: Long): TimerRun {
    if (status == RunStatus.COMPLETED) return this
    val stage = stages.getOrNull(stageIndexAt(positionAt(nowMs))) ?: return this
    val target = stage.endMs
    if (target >= durationMs) return complete(nowMs)
    return copy(startedAtMs = nowMs - target, positionMs = target, handledMs = target)
  }

  /** Ended now, unless it had already run out. */
  fun finish(nowMs: Long): TimerRun =
    if (status == RunStatus.COMPLETED) this else complete(nowMs)

  private fun complete(atMs: Long): TimerRun = copy(
    status = RunStatus.COMPLETED,
    positionMs = durationMs,
    handledMs = durationMs,
    finishedAtMs = atMs
  )

  /** The run caught up to `nowMs`, and the cues that came due on the way. */
  fun advance(nowMs: Long): Pair<TimerRun, List<RunCue>> {
    if (status != RunStatus.RUNNING) return this to emptyList()
    val position = positionAt(nowMs)
    val due = cues.filter { it.atMs > handledMs && it.atMs <= position }
    val next = if (position >= durationMs) {
      complete(startedAtMs + durationMs)
    } else {
      copy(handledMs = maxOf(handledMs, position))
    }
    return next to due
  }

  /** Wall-clock time of the next cue, or null when none is left or the run stands still. */
  fun nextWakeMs(): Long? {
    if (status != RunStatus.RUNNING) return null
    val cue = cues.filter { it.atMs > handledMs }.minByOrNull { it.atMs } ?: return null
    return startedAtMs + cue.atMs
  }

  fun toJson(): JSONObject = JSONObject()
    .put("runId", runId)
    .put("title", title)
    .put("url", url)
    .put("status", status.key)
    .put("startedAtMs", startedAtMs)
    .put("positionMs", positionMs)
    .put("handledMs", handledMs)
    .put("hidden", hidden)
    .put("finishedAtMs", finishedAtMs)
    .put("restore", restore)
    .put(
      "stages",
      JSONArray(
        stages.map {
          JSONObject()
            .put("name", it.name)
            .put("startMs", it.startMs)
            .put("endMs", it.endMs)
            .put("note", it.note)
        }
      )
    )
    .put(
      "cues",
      JSONArray(
        cues.map {
          JSONObject()
            .put("atMs", it.atMs)
            .put("kind", if (it.isStageEnd) "stage" else "agitate")
            .put("title", it.title)
            .put("body", it.body)
        }
      )
    )

  companion object {
    private fun objects(array: JSONArray): List<JSONObject> =
      List(array.length()) { array.getJSONObject(it) }

    private fun stagesOf(json: JSONObject): List<RunStage> =
      objects(json.getJSONArray("stages")).map {
        RunStage(
          name = it.getString("name"),
          startMs = it.getLong("startMs"),
          endMs = it.getLong("endMs"),
          note = if (it.isNull("note")) null else it.getString("note")
        )
      }

    private fun cuesOf(json: JSONObject): List<RunCue> =
      objects(json.getJSONArray("cues")).map {
        RunCue(
          atMs = it.getLong("atMs"),
          isStageEnd = it.getString("kind") == "stage",
          title = it.getString("title"),
          body = it.getString("body")
        )
      }

    /** The stored form, from `toJson`. */
    fun fromJson(json: JSONObject): TimerRun = TimerRun(
      runId = json.getString("runId"),
      title = json.getString("title"),
      url = json.getString("url"),
      status = RunStatus.of(json.getString("status")),
      startedAtMs = json.getLong("startedAtMs"),
      positionMs = json.getLong("positionMs"),
      handledMs = json.getLong("handledMs"),
      hidden = json.getBoolean("hidden"),
      finishedAtMs = json.getLong("finishedAtMs"),
      stages = stagesOf(json),
      cues = cuesOf(json),
      restore = json.getString("restore")
    )

    /** What the app sends (`src/lib/timer/android-run.ts`): a position and when it was taken. */
    fun fromPlan(json: JSONObject, previous: TimerRun?): TimerRun {
      val position = json.getLong("positionMs")
      val runId = json.getString("runId")
      return TimerRun(
        runId = runId,
        title = json.getString("title"),
        url = json.getString("url"),
        status = RunStatus.of(json.getString("status")),
        startedAtMs = json.getLong("asOfMs") - position,
        positionMs = position,
        handledMs = position,
        hidden = previous?.runId == runId && previous.hidden,
        finishedAtMs = 0L,
        stages = stagesOf(json),
        cues = cuesOf(json),
        restore = json.getString("restore")
      )
    }
  }
}
