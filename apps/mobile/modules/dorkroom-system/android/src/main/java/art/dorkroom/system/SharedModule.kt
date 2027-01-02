package art.dorkroom.system

import android.content.Context
import android.content.SharedPreferences
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Values the app shares with its Quick Settings tiles. Same name and functions
 * as the iOS module over the App Group (`modules/dorkroom-shared`), so the
 * safelight store uses either without knowing which.
 */
class SharedModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DorkroomShared")

    Function("getSharedBool") { key: String -> SharedValues.getBool(context, key) }

    Function("setSharedBool") { key: String, value: Boolean ->
      SharedValues.setBool(context, key, value)
    }

    Function("getSharedNumber") { key: String -> SharedValues.getNumber(context, key) }

    Function("setSharedNumber") { key: String, value: Double ->
      SharedValues.setNumber(context, key, value)
    }

    // The tile reads the value each time the Quick Settings panel opens.
    Function("reloadControls") { _: String? -> }
  }
}

internal object SharedValues {
  const val SAFELIGHT_ON = "safelightOn"
  const val SAFELIGHT_CHANGED_AT = "safelightChangedAt"

  private fun preferences(context: Context): SharedPreferences =
    context.getSharedPreferences("dorkroom_shared", Context.MODE_PRIVATE)

  fun getBool(context: Context, key: String): Boolean? =
    preferences(context).let { if (it.contains(key)) it.getBoolean(key, false) else null }

  fun setBool(context: Context, key: String, value: Boolean) =
    preferences(context).edit().putBoolean(key, value).apply()

  // Preferences hold no doubles; the bits of one fit a long exactly.
  fun getNumber(context: Context, key: String): Double? =
    preferences(context).let {
      if (it.contains(key)) Double.fromBits(it.getLong(key, 0L)) else null
    }

  fun setNumber(context: Context, key: String, value: Double) =
    preferences(context).edit().putLong(key, value.toRawBits()).apply()
}
