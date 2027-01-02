package art.dorkroom.system

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** A Quick Settings tile that opens one of the app's links. */
abstract class LinkTile(private val url: String) : TileService() {
  override fun onStartListening() {
    val tile = qsTile ?: return
    // A button, not a switch: never drawn as on.
    tile.state = Tile.STATE_INACTIVE
    tile.updateTile()
  }

  override fun onClick() {
    if (isLocked) unlockAndRun(::open) else open()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  private fun open() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(
        PendingIntent.getActivity(
          this,
          0,
          Links.intent(this, url),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      )
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(Links.intent(this, url))
    }
  }
}

// The links of the Control Center controls on iOS (plugins/with-widget-controls).
class MeterTile : LinkTile("dorkroom://meter")

class LogFrameTile : LinkTile("dorkroom://log-frame")

class StartTimerTile : LinkTile("dorkroom://develop/recipes/timer?start=last")

/**
 * Turns the app's red screen on or off without opening it. The app takes the
 * newer of this value and its own when it is next in front (`safelight-store.ts`),
 * so the value and the moment it changed are written together. Not an "active"
 * tile, so the system asks it to draw each time the panel opens and it never
 * shows a stale state.
 */
class SafelightTile : TileService() {
  override fun onStartListening() = draw()

  override fun onClick() {
    val on = !isOn()
    val last = SharedValues.getNumber(this, SharedValues.SAFELIGHT_CHANGED_AT) ?: 0.0
    val changedAt = maxOf(System.currentTimeMillis().toDouble(), last + 1)
    // The stamp first, the store's own order for a change that starts here.
    SharedValues.setNumber(this, SharedValues.SAFELIGHT_CHANGED_AT, changedAt)
    SharedValues.setBool(this, SharedValues.SAFELIGHT_ON, on)
    draw()
  }

  private fun isOn(): Boolean =
    SharedValues.getBool(this, SharedValues.SAFELIGHT_ON) == true

  private fun draw() {
    val tile = qsTile ?: return
    val on = isOn()
    tile.state = if (on) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle = getString(if (on) R.string.dorkroom_on else R.string.dorkroom_off)
    }
    tile.updateTile()
  }
}
