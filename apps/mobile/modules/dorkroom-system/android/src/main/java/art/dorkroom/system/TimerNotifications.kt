package art.dorkroom.system

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.format.DateFormat
import java.util.Date
import java.util.Locale

/**
 * The timer's notifications. The ongoing one is the Live Activity's equivalent:
 * the system counts the stage down by itself, and `TimerRunner` redraws it at
 * every stage end. Alerts go out on a channel per sound, because a channel's
 * sound cannot change after it is made.
 */
internal object TimerNotifications {
  private const val CHANNEL_ONGOING = "timer-running"
  private const val CHANNEL_STAGE = "timer-stage"
  private const val CHANNEL_AGITATE = "timer-agitate"

  private const val ID_ONGOING = 4101
  private const val ID_STAGE = 4102
  private const val ID_AGITATE = 4103

  /** How long "Agitate" stays up: it is only true while it is happening. */
  private const val AGITATE_SHOWN_MS = 60_000L

  private val STAGE_VIBRATION = longArrayOf(0, 600, 200, 600, 200, 600)
  private val AGITATE_VIBRATION = longArrayOf(0, 250, 150, 250)

  /** Android 16 shows such a notification as a live update. Ignored before. */
  private const val EXTRA_REQUEST_PROMOTED_ONGOING = "android.requestPromotedOngoing"

  private fun manager(context: Context): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  fun allowed(context: Context): Boolean = manager(context).areNotificationsEnabled()

  /** Whether the user has switched the stage alerts off in the system settings. */
  fun stageAlertsSilenced(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val channel = manager(context).getNotificationChannel(CHANNEL_STAGE) ?: return false
    return channel.importance == NotificationManager.IMPORTANCE_NONE
  }

  // The sounds are the app's own files (the expo-notifications plugin copies
  // them to res/raw), played as an alarm: on the alarm volume, like the system
  // Clock's timer, so a phone on silent still says the developer is done.
  private fun sound(context: Context, name: String): Uri =
    Uri.parse("android.resource://${context.packageName}/raw/$name")

  private val alarmAudio: AudioAttributes
    get() = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

  fun createChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val ongoing = NotificationChannel(
      CHANNEL_ONGOING,
      context.getString(R.string.dorkroom_channel_running),
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = context.getString(R.string.dorkroom_channel_running_description)
      setSound(null, null)
      enableVibration(false)
      setShowBadge(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    val stage = NotificationChannel(
      CHANNEL_STAGE,
      context.getString(R.string.dorkroom_channel_stage),
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = context.getString(R.string.dorkroom_channel_stage_description)
      setSound(sound(context, "cue_stage"), alarmAudio)
      enableVibration(true)
      vibrationPattern = STAGE_VIBRATION
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    val agitate = NotificationChannel(
      CHANNEL_AGITATE,
      context.getString(R.string.dorkroom_channel_agitate),
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = context.getString(R.string.dorkroom_channel_agitate_description)
      setSound(sound(context, "cue_agitate"), alarmAudio)
      enableVibration(true)
      vibrationPattern = AGITATE_VIBRATION
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager(context).createNotificationChannels(listOf(stage, agitate, ongoing))
  }

  private fun builder(context: Context, channel: String): Notification.Builder {
    createChannels(context)
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, channel)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }
    return builder
      .setSmallIcon(R.drawable.dorkroom_ic_timer)
      .setColor(context.getColor(R.color.dorkroom_develop))
      .setVisibility(Notification.VISIBILITY_PUBLIC)
  }

  private fun broadcast(context: Context, action: String): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, TimerReceiver::class.java).setAction(action),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

  private fun button(
    context: Context,
    icon: Int,
    label: Int,
    action: String
  ): Notification.Action = Notification.Action.Builder(
    Icon.createWithResource(context, icon),
    context.getString(label),
    broadcast(context, action)
  ).build()

  fun showOngoing(context: Context, run: TimerRun) {
    val now = System.currentTimeMillis()
    val position = run.positionAt(now)
    val index = run.stageIndexAt(position)
    val stage = run.stages.getOrNull(index) ?: return
    val running = run.status == RunStatus.RUNNING
    val next = run.nextStage(index)?.let {
      context.getString(R.string.dorkroom_timer_next, it.name)
    } ?: context.getString(R.string.dorkroom_timer_last_stage)

    val builder = builder(context, CHANNEL_ONGOING)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSubText(run.title)
      .setContentIntent(Links.open(context, run.url))
      .setDeleteIntent(broadcast(context, TimerReceiver.ACTION_DISMISSED))
      .addExtras(Bundle().apply { putBoolean(EXTRA_REQUEST_PROMOTED_ONGOING, true) })
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setCategory(Notification.CATEGORY_STOPWATCH)
    } else {
      builder.setCategory(Notification.CATEGORY_PROGRESS)
    }

    if (running) {
      val endsAt = DateFormat.getTimeFormat(context).format(Date(run.startedAtMs + run.durationMs))
      val lines = listOfNotNull(
        next,
        stage.note,
        context.getString(R.string.dorkroom_timer_ends, endsAt)
      )
      builder
        .setContentTitle(stage.name)
        .setContentText(next)
        .setStyle(Notification.BigTextStyle().bigText(lines.joinToString("\n")))
        .setShowWhen(true)
        .setWhen(run.startedAtMs + stage.endMs)
        .setUsesChronometer(true)
        .setChronometerCountDown(true)
        .addAction(
          button(
            context,
            R.drawable.dorkroom_ic_pause,
            R.string.dorkroom_timer_pause,
            TimerReceiver.ACTION_PAUSE
          )
        )
    } else {
      val left = clock(stage.endMs - position)
      val text = "${context.getString(R.string.dorkroom_timer_left, left)} · $next"
      builder
        .setContentTitle(context.getString(R.string.dorkroom_timer_paused, stage.name))
        .setContentText(text)
        .setStyle(Notification.BigTextStyle().bigText(text))
        .setShowWhen(false)
        .addAction(
          button(
            context,
            R.drawable.dorkroom_ic_play,
            R.string.dorkroom_timer_resume,
            TimerReceiver.ACTION_RESUME
          )
        )
    }
    builder.addAction(
      button(
        context,
        R.drawable.dorkroom_ic_skip,
        R.string.dorkroom_timer_skip,
        TimerReceiver.ACTION_SKIP
      )
    )
    manager(context).notify(ID_ONGOING, builder.build())
  }

  fun cancelOngoing(context: Context) = manager(context).cancel(ID_ONGOING)

  fun cancelAlerts(context: Context) {
    manager(context).cancel(ID_STAGE)
    manager(context).cancel(ID_AGITATE)
  }

  fun alert(context: Context, cue: RunCue, url: String, atMs: Long) {
    val channel = if (cue.isStageEnd) CHANNEL_STAGE else CHANNEL_AGITATE
    val builder = builder(context, channel)
      .setContentTitle(cue.title)
      .setContentText(cue.body)
      .setCategory(Notification.CATEGORY_ALARM)
      .setShowWhen(true)
      .setWhen(atMs)
      .setAutoCancel(true)
      .setContentIntent(Links.open(context, url))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (!cue.isStageEnd) builder.setTimeoutAfter(AGITATE_SHOWN_MS)
    } else {
      @Suppress("DEPRECATION")
      builder
        .setPriority(Notification.PRIORITY_HIGH)
        .setSound(
          sound(context, if (cue.isStageEnd) "cue_stage" else "cue_agitate"),
          alarmAudio
        )
        .setVibrate(if (cue.isStageEnd) STAGE_VIBRATION else AGITATE_VIBRATION)
    }
    val manager = manager(context)
    // Posting over the last alert of the same kind sounds again. A stage end
    // makes an "Agitate" left from that stage wrong.
    if (cue.isStageEnd) manager.cancel(ID_AGITATE)
    manager.notify(if (cue.isStageEnd) ID_STAGE else ID_AGITATE, builder.build())
  }

  /** Time left as the app shows it: 6:05, or 1:02:09. Rounded up, as a countdown is read. */
  fun clock(ms: Long): String {
    val total = (ms.coerceAtLeast(0L) + 999L) / 1000L
    val hours = total / 3600
    val minutes = total / 60 % 60
    val seconds = total % 60
    return if (hours > 0) {
      String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
    } else {
      String.format(Locale.US, "%d:%02d", minutes, seconds)
    }
  }
}
