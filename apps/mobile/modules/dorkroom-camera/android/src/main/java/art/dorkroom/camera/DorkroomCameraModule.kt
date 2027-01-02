package art.dorkroom.camera

import android.app.ActivityManager
import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DorkroomCameraModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val exposure = ExposureReader()

  override fun definition() = ModuleDefinition {
    Name("DorkroomCamera")

    AsyncFunction("startExposure") { cameraId: String, promise: Promise ->
      exposure.start(context, cameraId) { failure ->
        if (failure == null) {
          promise.resolve(null)
        } else {
          promise.reject(CodedException("ERR_EXPOSURE", failure.message, failure))
        }
      }
    }

    Function("stopExposure") {
      exposure.stop()
    }

    Function("latestExposure") {
      exposure.latest()
    }

    Function("exposureStep") { cameraId: String ->
      exposureStep(context, cameraId)
    }

    Function("totalMemory") {
      val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      manager.getMemoryInfo(info)
      info.totalMem.toDouble()
    }

    AsyncFunction("prepareImage") { uri: String, maxPixels: Double ->
      prepareImage(context, uri, maxPixels.toLong())
    }

    AsyncFunction("saveImage") { uri: String ->
      saveImage(context, uri)
    }

    OnDestroy {
      exposure.stop()
    }
  }
}
