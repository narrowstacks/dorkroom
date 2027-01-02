package art.dorkroom.safelight

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * Multiplies everything drawn under it in the same window by pure red, so no
 * green or blue is left. A Porter-Duff transfer mode blends with the window
 * directly and exists on every Android version, unlike `BlendMode` (Android
 * 10), which React Native's `mixBlendMode` needs.
 */
class MultiplyView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val red = Paint().apply {
    color = Color.RED
    xfermode = PorterDuffXfermode(PorterDuff.Mode.MULTIPLY)
  }

  init {
    setWillNotDraw(false)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), red)
  }
}
