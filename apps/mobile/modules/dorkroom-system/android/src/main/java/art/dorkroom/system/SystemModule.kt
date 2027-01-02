package art.dorkroom.system

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The JavaScript side of the timer notifications and the home screen widgets. */
class SystemModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DorkroomSystem")

    Events("onTimerChanged")

    OnCreate {
      TimerRunner.onChangedOutsideApp = { sendEvent("onTimerChanged") }
    }

    OnDestroy {
      TimerRunner.onChangedOutsideApp = null
      TimerRunner.appInFront = false
    }

    OnActivityEntersForeground {
      TimerRunner.appInFront = true
      TimerNotifications.cancelAlerts(context)
      // A notification or alarm permission may have been granted in Settings.
      TimerRunner.tick(context)
    }

    OnActivityEntersBackground {
      TimerRunner.appInFront = false
    }

    Function("getTimer") { TimerRunner.describe(context) }

    Function("pushTimer") { plan: String, baseRev: Double ->
      TimerRunner.push(context, plan, baseRev.toLong())
    }

    Function("finishTimer") { baseRev: Double ->
      TimerRunner.finish(context, baseRev.toLong())
    }

    Function("clearTimer") { baseRev: Double ->
      TimerRunner.clear(context, baseRev.toLong())
    }

    Function("refreshTimer") { TimerRunner.tick(context) }

    Function("setWidget") { name: String, props: String ->
      Widgets.setProps(context, name, props)
    }

    Function("areAlertsAllowed") {
      TimerNotifications.allowed(context) && !TimerNotifications.stageAlertsSilenced(context)
    }

    Function("areExactAlarmsAllowed") { TimerAlarms.canBeExact(context) }

    Function("openNotificationSettings") {
      open(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        } else {
          appDetails()
        }
      )
    }

    Function("openExactAlarmSettings") {
      open(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri())
        } else {
          appDetails()
        }
      )
    }
  }

  private fun packageUri(): Uri = Uri.fromParts("package", context.packageName, null)

  private fun appDetails(): Intent =
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri())

  private fun open(intent: Intent) {
    val activity: Activity? = appContext.currentActivity
    try {
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    } catch (_: android.content.ActivityNotFoundException) {
      context.startActivity(appDetails().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
