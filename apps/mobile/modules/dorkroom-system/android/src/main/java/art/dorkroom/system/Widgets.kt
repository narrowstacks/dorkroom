package art.dorkroom.system

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.SystemClock
import android.text.format.DateFormat
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import java.util.Date
import org.json.JSONObject

/**
 * The four home screen widgets. Each draws the props the app built for it
 * (the same pure builders as on iOS, in `src/lib/widgets`), stored by name, so
 * it can redraw with the app closed. Nothing else about the film log reaches
 * them: no places, notes or photo names. The timer widget draws the stored run
 * instead, redrawn by `TimerRunner` at every stage end.
 */
internal object Widgets {
  const val ROLL = "RollWidget"
  const val LAST_RESULT = "LastResultWidget"
  const val TIMER = "TimerWidget"
  const val FAVORITES = "FavoritesWidget"

  private val PROVIDERS = mapOf(
    ROLL to RollWidget::class.java,
    LAST_RESULT to LastResultWidget::class.java,
    TIMER to TimerWidget::class.java,
    FAVORITES to FavoritesWidget::class.java
  )

  fun props(context: Context, name: String): JSONObject? =
    Store.read(context, "widget-$name")?.let {
      try {
        JSONObject(it)
      } catch (_: org.json.JSONException) {
        null
      }
    }

  fun setProps(context: Context, name: String, props: String) {
    val provider = PROVIDERS[name] ?: return
    Store.write(context, "widget-$name", props)
    refresh(context, provider)
  }

  fun ids(context: Context, provider: Class<*>): IntArray =
    AppWidgetManager.getInstance(context)
      ?.getAppWidgetIds(ComponentName(context, provider))
      ?: IntArray(0)

  /** Redraws the placed copies of one widget, through its own `onUpdate`. */
  fun refresh(context: Context, provider: Class<out DorkroomWidget>) {
    val ids = ids(context, provider)
    if (ids.isEmpty()) return
    val manager = AppWidgetManager.getInstance(context) ?: return
    provider.getDeclaredConstructor().newInstance().onUpdate(context, manager, ids)
  }
}

/** Draws each placed copy; one that cannot be drawn never takes the app down. */
abstract class DorkroomWidget : AppWidgetProvider() {
  /** `wide`: room for two columns' worth of content. */
  internal abstract fun draw(context: Context, wide: Boolean): RemoteViews

  final override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) {
      try {
        val width = manager.getAppWidgetOptions(id)
          .getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        manager.updateAppWidget(id, draw(context, width >= WIDE_DP))
      } catch (error: RuntimeException) {
        Log.e("DorkroomWidget", "${javaClass.simpleName} could not be drawn", error)
      }
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    id: Int,
    options: Bundle
  ) = onUpdate(context, manager, intArrayOf(id))

  private companion object {
    const val WIDE_DP = 240
  }
}

/** Shows `text`, or takes the line away when there is none. */
private fun RemoteViews.line(id: Int, text: String?) {
  setTextViewText(id, text.orEmpty())
  setViewVisibility(id, if (text.isNullOrEmpty()) View.GONE else View.VISIBLE)
}

private fun RemoteViews.opens(context: Context, id: Int, url: String) =
  setOnClickPendingIntent(id, Links.open(context, url))

class RollWidget : DorkroomWidget() {
  override fun draw(context: Context, wide: Boolean): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.dorkroom_widget_roll)
    val props = Widgets.props(context, Widgets.ROLL)
    if (props != null && props.getBoolean("hasRoll")) {
      views.line(R.id.dorkroom_title, props.getString("label"))
      views.line(R.id.dorkroom_detail, props.getString("exposure"))
      views.line(R.id.dorkroom_hint, props.getString("camera"))
      views.line(R.id.dorkroom_value, props.getString("frames"))
    } else {
      views.line(R.id.dorkroom_title, context.getString(R.string.dorkroom_no_roll))
      views.line(R.id.dorkroom_detail, null)
      views.line(R.id.dorkroom_hint, context.getString(R.string.dorkroom_no_roll_hint))
      views.line(R.id.dorkroom_value, null)
    }
    views.opens(
      context,
      android.R.id.background,
      props?.getString("url") ?: "dorkroom://shoot/film-log"
    )
    return views
  }
}

class LastResultWidget : DorkroomWidget() {
  override fun draw(context: Context, wide: Boolean): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.dorkroom_widget_answers)
    val props = Widgets.props(context, Widgets.LAST_RESULT)
    val rows = props?.getJSONArray("rows")
    val slots = listOf(
      R.id.dorkroom_label_1 to R.id.dorkroom_value_1,
      R.id.dorkroom_label_2 to R.id.dorkroom_value_2
    )
    slots.forEachIndexed { index, (label, value) ->
      val row = rows?.optJSONObject(index)
      views.line(label, row?.getString("label"))
      views.line(value, row?.getString("value"))
    }
    val empty = rows == null || rows.length() == 0
    views.line(
      R.id.dorkroom_title,
      if (empty) context.getString(R.string.dorkroom_no_answers) else null
    )
    views.line(
      R.id.dorkroom_hint,
      if (empty) {
        props?.getString("emptyHint") ?: context.getString(R.string.dorkroom_open_app)
      } else {
        null
      }
    )
    views.opens(
      context,
      android.R.id.background,
      props?.getString("url") ?: "dorkroom://shoot"
    )
    return views
  }
}

class FavoritesWidget : DorkroomWidget() {
  override fun draw(context: Context, wide: Boolean): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.dorkroom_widget_favorites)
    val props = Widgets.props(context, Widgets.FAVORITES)
    val cells = props?.getJSONArray("cells")
    val columns = if (wide) 4 else 2
    val rows = listOf(R.id.dorkroom_row_1, R.id.dorkroom_row_2)
    val count = minOf(cells?.length() ?: 0, columns * rows.size)

    rows.forEachIndexed { rowIndex, row ->
      views.removeAllViews(row)
      val first = rowIndex * columns
      views.setViewVisibility(row, if (count > first) View.VISIBLE else View.GONE)
      if (count <= first) return@forEachIndexed
      for (index in first until first + columns) {
        val view = RemoteViews(context.packageName, R.layout.dorkroom_widget_favorite_cell)
        val cell = if (index < count) cells?.getJSONObject(index) else null
        if (cell == null) {
          // An empty place, so a short row keeps its columns.
          view.setViewVisibility(R.id.dorkroom_cell, View.INVISIBLE)
        } else {
          val name = cell.getString("name")
          view.setTextViewText(R.id.dorkroom_cell_name, name)
          view.setImageViewResource(R.id.dorkroom_cell_icon, ToolIcons.of(cell.getString("id")))
          view.setInt(
            R.id.dorkroom_cell_icon,
            "setColorFilter",
            Color.parseColor(cell.getString("accent"))
          )
          view.setContentDescription(
            R.id.dorkroom_cell,
            context.getString(R.string.dorkroom_open_tool, name)
          )
          view.opens(context, R.id.dorkroom_cell, cell.getString("url"))
        }
        views.addView(row, view)
      }
    }

    val empty = count == 0
    views.line(
      R.id.dorkroom_title,
      if (empty) {
        props?.getString("emptyTitle") ?: context.getString(R.string.dorkroom_widget_favorites)
      } else {
        null
      }
    )
    views.line(
      R.id.dorkroom_hint,
      if (empty) {
        props?.getString("emptyHint") ?: context.getString(R.string.dorkroom_open_app)
      } else {
        null
      }
    )
    views.opens(
      context,
      android.R.id.background,
      props?.getString("url") ?: "dorkroom://search"
    )
    return views
  }
}

/** Each tool's icon, by tool id (the app's own Lucide icons). A test keeps the list whole. */
internal object ToolIcons {
  private val BY_ID = mapOf(
    "meter" to R.drawable.dorkroom_tool_meter,
    "film-log" to R.drawable.dorkroom_tool_film_log,
    "reciprocity" to R.drawable.dorkroom_tool_reciprocity,
    "camera-exposure" to R.drawable.dorkroom_tool_camera_exposure,
    "lens" to R.drawable.dorkroom_tool_lens,
    "recipes" to R.drawable.dorkroom_tool_recipes,
    "timer" to R.drawable.dorkroom_tool_timer,
    "negative-inverter" to R.drawable.dorkroom_tool_negative_inverter,
    "border" to R.drawable.dorkroom_tool_border,
    "exposure" to R.drawable.dorkroom_tool_exposure,
    "resize" to R.drawable.dorkroom_tool_resize,
    "mat" to R.drawable.dorkroom_tool_mat
  )

  fun of(toolId: String): Int = BY_ID[toolId] ?: R.drawable.dorkroom_tool_timer
}

class TimerWidget : DorkroomWidget() {
  override fun draw(context: Context, wide: Boolean): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.dorkroom_widget_timer)
    val now = System.currentTimeMillis()
    val run = TimerRunner.current(context)
    when {
      run == null -> drawIdle(context, views)
      run.status != RunStatus.COMPLETED -> drawActive(context, views, run, now)
      now < run.finishedAtMs + DONE_SHOWN_MS -> drawDone(context, views, run)
      else -> drawIdle(context, views)
    }
    views.opens(context, android.R.id.background, run?.url ?: TIMER_URL)
    return views
  }

  private fun drawActive(context: Context, views: RemoteViews, run: TimerRun, now: Long) {
    val position = run.positionAt(now)
    val index = run.stageIndexAt(position)
    val stage = run.stages[index]
    val timed = run.stages.filter { it.endMs > it.startMs }
    val next = run.nextStage(index)
    val running = run.status == RunStatus.RUNNING

    views.line(R.id.dorkroom_header, run.title)
    views.line(
      R.id.dorkroom_title,
      if (running) stage.name else context.getString(R.string.dorkroom_timer_paused, stage.name)
    )
    views.setViewVisibility(
      R.id.dorkroom_chronometer,
      if (running) View.VISIBLE else View.GONE
    )
    if (running) {
      val endsInMs = run.startedAtMs + stage.endMs - now
      views.setChronometerCountDown(R.id.dorkroom_chronometer, true)
      views.setChronometer(
        R.id.dorkroom_chronometer,
        SystemClock.elapsedRealtime() + endsInMs,
        null,
        true
      )
    }
    views.line(
      R.id.dorkroom_value,
      if (running) null else TimerNotifications.clock(stage.endMs - position)
    )
    views.line(
      R.id.dorkroom_detail,
      next?.let { context.getString(R.string.dorkroom_timer_next, it.name) }
        ?: context.getString(R.string.dorkroom_timer_last_stage)
    )
    val number = timed.indexOf(stage) + 1
    views.line(
      R.id.dorkroom_hint,
      if (number > 0) {
        context.getString(R.string.dorkroom_timer_stage_of, number, timed.size)
      } else {
        null
      }
    )
  }

  private fun drawDone(context: Context, views: RemoteViews, run: TimerRun) {
    val at = DateFormat.getTimeFormat(context).format(Date(run.finishedAtMs))
    views.line(R.id.dorkroom_header, run.title)
    views.line(R.id.dorkroom_title, context.getString(R.string.dorkroom_timer_done))
    views.stopChronometer()
    views.line(R.id.dorkroom_value, null)
    views.line(R.id.dorkroom_detail, context.getString(R.string.dorkroom_timer_finished, at))
    views.line(R.id.dorkroom_hint, null)
  }

  private fun drawIdle(context: Context, views: RemoteViews) {
    val idleLine = Widgets.props(context, Widgets.TIMER)?.getString("idleLine")
    views.line(R.id.dorkroom_header, null)
    views.line(R.id.dorkroom_title, context.getString(R.string.dorkroom_widget_timer))
    views.stopChronometer()
    views.line(R.id.dorkroom_value, null)
    views.line(
      R.id.dorkroom_detail,
      idleLine ?: context.getString(R.string.dorkroom_timer_open)
    )
    views.line(R.id.dorkroom_hint, null)
  }

  private fun RemoteViews.stopChronometer() {
    setChronometer(R.id.dorkroom_chronometer, SystemClock.elapsedRealtime(), null, false)
    setViewVisibility(R.id.dorkroom_chronometer, View.GONE)
  }

  internal companion object {
    private const val TIMER_URL = "dorkroom://develop/recipes/timer"

    /** As long as on iOS (`DONE_SHOWN_MS` in `widget-timeline.ts`). */
    private const val DONE_SHOWN_MS = 30 * 60 * 1000L

    fun refresh(context: Context) {
      if (Widgets.ids(context, TimerWidget::class.java).isEmpty()) return
      Widgets.refresh(context, TimerWidget::class.java)
      val run = TimerRunner.current(context) ?: return
      val idleAt = run.finishedAtMs + DONE_SHOWN_MS
      if (run.status != RunStatus.COMPLETED || idleAt <= System.currentTimeMillis()) return
      // "Done" goes back to idle then. Any time soon after will do, without
      // waking the phone: nobody sees the widget while it sleeps.
      val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      alarms.set(
        AlarmManager.RTC,
        idleAt,
        PendingIntent.getBroadcast(
          context,
          0,
          Intent(context, TimerReceiver::class.java)
            .setAction(TimerReceiver.ACTION_WIDGET_IDLE),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      )
    }
  }
}
