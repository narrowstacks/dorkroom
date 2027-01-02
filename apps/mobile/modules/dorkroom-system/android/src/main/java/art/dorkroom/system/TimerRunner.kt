package art.dorkroom.system

import android.content.Context
import android.util.Log
import org.json.JSONObject

/**
 * Keeps the system's view of a Process Timer run right with or without the
 * app's JavaScript: the next exact alarm, the ongoing notification and the
 * timer widget. The run is stored after every change, so an alarm, a button or
 * a restart can rebuild everything from it in a fresh process.
 *
 * The app's timer store is the source of truth while it runs. Both sides change
 * the run under a revision number: a notification button raises it, and a push
 * from the app that was made against an older revision is refused and gets the
 * current run back, so a press can never be overwritten by a screen that had
 * not seen it yet.
 */
internal object TimerRunner {
  private const val TAG = "DorkroomTimer"

  /** A stage that ended longer ago than this (the phone was off) is not announced. */
  private const val STAGE_ALERT_MAX_LATE_MS = 60 * 60 * 1000L

  /** An agitation start heard later than this would be wrong advice. */
  private const val AGITATE_ALERT_MAX_LATE_MS = 15 * 1000L

  /** Set while the app is in front: its own sounds cover the cues. */
  @Volatile
  var appInFront = false

  /** Told after a notification button changed the run. */
  @Volatile
  var onChangedOutsideApp: (() -> Unit)? = null

  private data class State(val rev: Long, val run: TimerRun?)

  private fun load(context: Context): State {
    val text = Store.read(context, Store.TIMER) ?: return State(0L, null)
    return try {
      val json = JSONObject(text)
      State(json.getLong("rev"), json.optJSONObject("run")?.let(TimerRun::fromJson))
    } catch (error: Exception) {
      Log.w(TAG, "Stored timer could not be read", error)
      State(0L, null)
    }
  }

  private fun save(context: Context, state: State) {
    val json = JSONObject().put("rev", state.rev)
    state.run?.let { json.put("run", it.toJson()) }
    Store.write(context, Store.TIMER, json.toString())
  }

  /** The run for the timer widget. */
  @Synchronized
  fun current(context: Context): TimerRun? = load(context).run

  private fun reply(state: State, accepted: Boolean): String {
    val now = System.currentTimeMillis()
    val json = JSONObject().put("rev", state.rev).put("accepted", accepted)
    state.run?.let {
      json.put(
        "run",
        JSONObject()
          .put("runId", it.runId)
          .put("status", it.status.key)
          .put("positionMs", it.positionAt(now))
          .put("asOfMs", now)
          .put("finishedAtMs", it.finishedAtMs)
          .put("restore", it.restore)
      )
    }
    return json.toString()
  }

  /** The stored run as the app reads it, without changing anything. */
  @Synchronized
  fun describe(context: Context): String = reply(load(context), true)

  /** The app's run replaces the stored one, unless a button changed it since `baseRev`. */
  @Synchronized
  fun push(context: Context, plan: String, baseRev: Long): String {
    val state = load(context)
    if (state.rev != baseRev) return reply(state, false)
    val next = State(state.rev + 1, TimerRun.fromPlan(JSONObject(plan), state.run))
    save(context, next)
    apply(context, next.run)
    return reply(next, true)
  }

  /**
   * The run ended in the app: the last stage was skipped, or the time ran out in
   * front of the user. It stays stored, so the widget can say "Done".
   */
  @Synchronized
  fun finish(context: Context, baseRev: Long): String {
    val state = load(context)
    if (state.rev != baseRev) return reply(state, false)
    val run = state.run ?: return reply(state, true)
    val now = System.currentTimeMillis()
    val next = State(state.rev + 1, run.advance(now).first.finish(now))
    save(context, next)
    apply(context, next.run)
    return reply(next, true)
  }

  /** The app has no run: it was reset. */
  @Synchronized
  fun clear(context: Context, baseRev: Long): String {
    val state = load(context)
    if (state.rev != baseRev) return reply(state, false)
    if (state.run == null) return reply(state, true)
    val next = State(state.rev + 1, null)
    save(context, next)
    apply(context, null)
    return reply(next, true)
  }

  /** A notification button. Done here first, then the app is told, if it is running. */
  fun act(context: Context, change: (TimerRun, Long) -> TimerRun) {
    synchronized(this) {
      // Anything due before the press is announced first.
      tick(context)
      val state = load(context)
      val run = state.run ?: return
      val changed = change(run, System.currentTimeMillis())
      if (changed == run) {
        apply(context, run)
        return
      }
      save(context, State(state.rev + 1, changed))
      apply(context, changed)
    }
    onChangedOutsideApp?.invoke()
  }

  /** The user swiped the ongoing notification away; the alerts go on. */
  @Synchronized
  fun hide(context: Context) {
    val state = load(context)
    val run = state.run ?: return
    save(context, state.copy(run = run.copy(hidden = true)))
  }

  /**
   * Announces what came due, then sets the next alarm and redraws. Runs on an
   * alarm, after a restart or an app update (both clear alarms) and when the
   * app comes to the front (a permission may have been granted meanwhile).
   */
  @Synchronized
  fun tick(context: Context) {
    val state = load(context)
    val run = state.run ?: return
    val now = System.currentTimeMillis()
    val (next, due) = run.advance(now)
    if (next != run) save(context, state.copy(run = next))
    if (!appInFront) announce(context, run, due, now)
    apply(context, next)
  }

  private fun announce(context: Context, run: TimerRun, due: List<RunCue>, now: Long) {
    // Late by several cues (the phone was off): one alert, for the last stage end.
    val stage = due.lastOrNull { it.isStageEnd }
    val cue = stage ?: due.lastOrNull() ?: return
    val at = run.startedAtMs + cue.atMs
    val limit = if (cue.isStageEnd) STAGE_ALERT_MAX_LATE_MS else AGITATE_ALERT_MAX_LATE_MS
    if (now - at > limit) return
    TimerNotifications.alert(context, cue, run.url, at)
  }

  private fun apply(context: Context, run: TimerRun?) {
    val wake = run?.nextWakeMs()
    if (wake != null) TimerAlarms.set(context, wake, run.url) else TimerAlarms.cancel(context)
    if (run == null || run.status == RunStatus.COMPLETED || run.hidden) {
      TimerNotifications.cancelOngoing(context)
    } else {
      TimerNotifications.showOngoing(context, run)
    }
    TimerWidget.refresh(context)
  }
}
