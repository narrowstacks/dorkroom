package art.dorkroom.system

import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.io.IOException

/**
 * Small JSON documents kept outside Android's backup (`noBackupFilesDir`): the
 * running timer and what the widgets show. Restoring a running timer from a
 * backup onto another phone would be wrong, and the widgets are refilled from
 * the film log when the app opens. Written atomically, so a process that dies
 * mid-write leaves the previous document.
 */
internal object Store {
  const val TIMER = "timer"

  private fun file(context: Context, name: String): AtomicFile {
    val directory = File(context.noBackupFilesDir, "dorkroom")
    directory.mkdirs()
    return AtomicFile(File(directory, "$name.json"))
  }

  @Synchronized
  fun read(context: Context, name: String): String? = try {
    String(file(context, name).readFully(), Charsets.UTF_8)
  } catch (_: IOException) {
    null
  }

  @Synchronized
  fun write(context: Context, name: String, text: String) {
    val target = file(context, name)
    val stream = target.startWrite()
    try {
      stream.write(text.toByteArray(Charsets.UTF_8))
      target.finishWrite(stream)
    } catch (error: IOException) {
      target.failWrite(stream)
      throw error
    }
  }
}
