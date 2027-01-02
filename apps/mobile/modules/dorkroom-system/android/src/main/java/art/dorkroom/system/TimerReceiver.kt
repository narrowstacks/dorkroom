package art.dorkroom.system

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Alarms, the notification's buttons, and the system events that clear alarms. */
class TimerReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val app = context.applicationContext
    try {
      when (intent.action) {
        ACTION_PAUSE -> TimerRunner.act(app) { run, now -> run.pause(now) }
        ACTION_RESUME -> TimerRunner.act(app) { run, now -> run.resume(now) }
        ACTION_SKIP -> TimerRunner.act(app) { run, now -> run.skip(now) }
        ACTION_DISMISSED -> TimerRunner.hide(app)
        ACTION_ALARM,
        Intent.ACTION_BOOT_COMPLETED,
        Intent.ACTION_MY_PACKAGE_REPLACED,
        AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED ->
          TimerRunner.tick(app)
        ACTION_WIDGET_IDLE -> TimerWidget.refresh(app)
      }
    } catch (error: Exception) {
      // A receiver that throws takes the app down with it.
      Log.e("DorkroomTimer", "Timer event failed: ${intent.action}", error)
    }
  }

  companion object {
    const val ACTION_ALARM = "art.dorkroom.system.timer.ALARM"
    const val ACTION_PAUSE = "art.dorkroom.system.timer.PAUSE"
    const val ACTION_RESUME = "art.dorkroom.system.timer.RESUME"
    const val ACTION_SKIP = "art.dorkroom.system.timer.SKIP"
    const val ACTION_DISMISSED = "art.dorkroom.system.timer.DISMISSED"
    const val ACTION_WIDGET_IDLE = "art.dorkroom.system.timer.WIDGET_IDLE"
  }
}
