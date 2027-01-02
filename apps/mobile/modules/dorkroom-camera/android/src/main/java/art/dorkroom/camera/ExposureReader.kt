package art.dorkroom.camera

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureResult
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.camera.core.impl.CameraCaptureCallback
import androidx.camera.core.impl.CameraCaptureResult
import androidx.camera.core.impl.CameraInfoInternal
import androidx.camera.lifecycle.ProcessCameraProvider
import java.util.concurrent.Executor

private class Reading(
  val exposureTimeNs: Long?,
  val sensitivity: Int?,
  val postRawBoost: Int?,
  val aperture: Float?,
  val arrivedAt: Long,
)

/**
 * Reads the exposure the camera chose for each frame.
 *
 * vision-camera 5.1 reports 0 for ISO and exposure time on Android, because
 * CameraX has no public way to read them from a session that is already built.
 * CameraX does hand every capture result to callbacks registered on the
 * camera's `CameraInfoInternal`, which is what its own zoom and torch state
 * use, and its provider is one per process, so the camera vision-camera opened
 * can be observed from here without touching its session.
 *
 * The listener stays on the camera, not on a session, so it survives the
 * session stopping and starting.
 */
@SuppressLint("RestrictedApi")
internal class ExposureReader {
  private val direct = Executor { it.run() }
  private val mainThread = Handler(Looper.getMainLooper()).let { handler ->
    Executor { handler.post(it) }
  }

  /** The start that may still attach. Guarded by `this`. */
  private var generation = 0
  private var attached: Pair<CameraInfoInternal, CameraCaptureCallback>? = null

  @Volatile private var reading: Reading? = null

  fun start(context: Context, cameraId: String, done: (Throwable?) -> Unit) {
    stop()
    val mine = synchronized(this) { generation }
    val fixedAperture = onlyAperture(context, cameraId)
    val future = try {
      ProcessCameraProvider.getInstance(context)
    } catch (failure: Throwable) {
      done(failure)
      return
    }
    future.addListener(
      {
        try {
          val info = future.get().availableCameraInfos
            .filterIsInstance<CameraInfoInternal>()
            .firstOrNull { it.cameraId == cameraId }
            ?: throw IllegalStateException("No camera with id $cameraId")
          attach(info, mine, fixedAperture)
          done(null)
        } catch (failure: Throwable) {
          done(failure)
        }
      },
      mainThread,
    )
  }

  @Synchronized
  private fun attach(info: CameraInfoInternal, mine: Int, fixedAperture: Float?) {
    // Stopped, or started again, while the provider was loading.
    if (mine != generation) return
    val callback = object : CameraCaptureCallback() {
      override fun onCaptureCompleted(
        captureConfigId: Int,
        cameraCaptureResult: CameraCaptureResult,
      ) {
        // Called for every frame on a camera thread: it must never throw.
        val result = try {
          cameraCaptureResult.captureResult
        } catch (_: Throwable) {
          null
        }
        reading = Reading(
          exposureTimeNs = result?.get(CaptureResult.SENSOR_EXPOSURE_TIME),
          sensitivity = result?.get(CaptureResult.SENSOR_SENSITIVITY),
          postRawBoost = result?.get(CaptureResult.CONTROL_POST_RAW_SENSITIVITY_BOOST),
          aperture = result?.get(CaptureResult.LENS_APERTURE) ?: fixedAperture,
          arrivedAt = SystemClock.elapsedRealtime(),
        )
      }
    }
    info.addSessionCaptureCallback(direct, callback)
    attached = info to callback
  }

  @Synchronized
  fun stop() {
    generation += 1
    attached?.let { (info, callback) ->
      try {
        info.removeSessionCaptureCallback(callback)
      } catch (_: Throwable) {
        // The camera is gone, and its listeners with it.
      }
    }
    attached = null
    reading = null
  }

  fun latest(): Map<String, Any?>? {
    val current = reading ?: return null
    return mapOf(
      "exposureTimeNs" to current.exposureTimeNs?.toDouble(),
      "sensitivity" to current.sensitivity?.toDouble(),
      "postRawBoost" to current.postRawBoost?.toDouble(),
      "aperture" to current.aperture?.toDouble(),
      "ageMs" to (SystemClock.elapsedRealtime() - current.arrivedAt).toDouble(),
    )
  }
}

private fun characteristics(context: Context, cameraId: String): CameraCharacteristics? =
  try {
    val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    manager.getCameraCharacteristics(cameraId)
  } catch (_: Throwable) {
    null
  }

/** The lens's f-number when it has exactly one: with several, only a frame can say. */
private fun onlyAperture(context: Context, cameraId: String): Float? =
  characteristics(context, cameraId)
    ?.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES)
    ?.singleOrNull()

/** EV per exposure compensation index, such as 1/3 or 1/6. */
internal fun exposureStep(context: Context, cameraId: String): Double? =
  characteristics(context, cameraId)
    ?.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP)
    ?.toDouble()
    ?.takeIf { it > 0.0 }
