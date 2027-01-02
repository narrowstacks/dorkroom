package art.dorkroom.system

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/** Opens the app at one of its own `dorkroom://` links, as any other link would. */
internal object Links {
  fun intent(context: Context, url: String): Intent =
    Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  /** Two links are two pending intents: the URL is part of the intent's identity. */
  fun open(context: Context, url: String): PendingIntent = PendingIntent.getActivity(
    context,
    0,
    intent(context, url),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )
}
