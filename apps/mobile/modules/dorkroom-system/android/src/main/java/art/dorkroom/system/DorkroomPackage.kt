package art.dorkroom.system

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/**
 * Android starts a task again with the intent that first opened it. Without
 * this, leaving the app after "Start last timer" and coming back from Recents
 * once the process was gone would start that timer a second time. A link is
 * followed only when it is the reason the app opens now.
 */
class DorkroomPackage : Package {
  override fun createApplicationLifecycleListeners(
    context: Context
  ): List<ApplicationLifecycleListener> = listOf(
    object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        application.registerActivityLifecycleCallbacks(ReplayedLinkGuard())
      }
    }
  )
}

private class ReplayedLinkGuard : Application.ActivityLifecycleCallbacks {
  // Android 10 and later. The only place that sees the real saved state:
  // MainActivity passes null on to `super.onCreate`.
  override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) =
    dropReplayed(activity, savedInstanceState != null)

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) =
    dropReplayed(activity, savedInstanceState != null)

  private fun dropReplayed(activity: Activity, restored: Boolean) {
    val intent = activity.intent ?: return
    val fromRecents = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
    if (!restored && !fromRecents) return
    if (intent.data?.scheme != "dorkroom") return
    activity.intent = Intent(intent).setAction(Intent.ACTION_MAIN).setData(null)
  }

  override fun onActivityStarted(activity: Activity) = Unit
  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivityStopped(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) = Unit
}
