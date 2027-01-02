package art.dorkroom.system

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * One alarm at a time, for the next cue; `TimerRunner.tick` sets the one after
 * it. It is an alarm clock alarm, the only kind Android neither batches nor
 * limits: `setExactAndAllowWhileIdle` has an hourly quota while the phone
 * dozes, which agitation every 30 seconds would use up. The cost is the alarm
 * icon in the status bar while a run is going.
 */
internal object TimerAlarms {
  private fun manager(context: Context): AlarmManager =
    context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  fun canBeExact(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager(context).canScheduleExactAlarms()

  private fun operation(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context,
    0,
    Intent(context, TimerReceiver::class.java).setAction(TimerReceiver.ACTION_ALARM),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  fun set(context: Context, atMs: Long, url: String) {
    val alarms = manager(context)
    val operation = operation(context)
    if (canBeExact(context)) {
      try {
        alarms.setAlarmClock(
          AlarmManager.AlarmClockInfo(atMs, Links.open(context, url)),
          operation
        )
        return
      } catch (error: SecurityException) {
        // Revoked between the check and the call.
        Log.w("DorkroomTimer", "Exact alarms are not allowed", error)
      }
    }
    // Not allowed to be exact: Android may deliver this minutes late. The timer
    // screen says so and links to the setting.
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, operation)
  }

  fun cancel(context: Context) = manager(context).cancel(operation(context))
}
