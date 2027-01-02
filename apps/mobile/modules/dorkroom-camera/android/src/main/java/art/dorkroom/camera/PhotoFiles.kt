package art.dorkroom.camera

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ColorSpace
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import androidx.exifinterface.media.ExifInterface
import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.util.UUID

/** Formats the Skia build in the app decodes by itself. */
private val SKIA_TYPES = setOf("image/jpeg", "image/png", "image/webp")
private const val JPEG_QUALITY = 95

private fun fileOf(uri: String): File {
  val parsed = Uri.parse(uri)
  val path = parsed.path
  if (parsed.scheme != "file" || path == null) {
    throw CodedException("ERR_PHOTO_FILE", "Not a file uri", null)
  }
  return File(path)
}

/** The smallest power of two that brings `pixels` within `maxPixels`. */
private fun sampleSize(pixels: Long, maxPixels: Long): Int {
  var sample = 1
  while (pixels / (sample.toLong() * sample) > maxPixels) sample *= 2
  return sample
}

internal fun prepareImage(context: Context, uri: String, maxPixels: Long): Map<String, Any> {
  val source = fileOf(uri)
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(source.path, bounds)
  if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
    throw CodedException("ERR_PHOTO_READ", "The file is not a photo this phone can read", null)
  }
  val pixels = bounds.outWidth.toLong() * bounds.outHeight
  if (pixels <= maxPixels && bounds.outMimeType in SKIA_TYPES) {
    return mapOf("uri" to uri, "originalPixels" to pixels.toDouble(), "temporary" to false)
  }

  val target = File(context.cacheDir, "prepared-${UUID.randomUUID()}.jpg")
  try {
    val sample = sampleSize(pixels, maxPixels.coerceAtLeast(1))
    // ImageDecoder turns the pixels upright for every format. Before Android 9
    // there is only BitmapFactory, which leaves them as stored, so the
    // orientation tag is carried over instead (and HEIC does not exist).
    val bitmap = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      decodeUpright(source, sample)
    } else {
      decodeAsStored(source, sample)
    }
    try {
      target.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }
    } finally {
      bitmap.recycle()
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) copyOrientation(source, target)
  } catch (failure: OutOfMemoryError) {
    target.delete()
    throw CodedException("ERR_PHOTO_MEMORY", "Not enough memory to open this photo", failure)
  } catch (failure: Exception) {
    target.delete()
    throw CodedException("ERR_PHOTO_READ", failure.message, failure)
  }
  return mapOf(
    "uri" to Uri.fromFile(target).toString(),
    "originalPixels" to pixels.toDouble(),
    "temporary" to true,
  )
}

@RequiresApi(Build.VERSION_CODES.P)
private fun decodeUpright(source: File, sample: Int): Bitmap =
  ImageDecoder.decodeBitmap(ImageDecoder.createSource(source)) { decoder, _, _ ->
    decoder.setTargetSampleSize(sample)
    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
  }

private fun decodeAsStored(source: File, sample: Int): Bitmap {
  val options = BitmapFactory.Options().apply { inSampleSize = sample }
  return BitmapFactory.decodeFile(source.path, options)
    ?: throw IllegalStateException("The photo could not be decoded")
}

private fun copyOrientation(source: File, target: File) {
  val orientation = ExifInterface(source).getAttribute(ExifInterface.TAG_ORIENTATION) ?: return
  ExifInterface(target).apply {
    setAttribute(ExifInterface.TAG_ORIENTATION, orientation)
    saveAttributes()
  }
}

internal fun saveImage(context: Context, uri: String) {
  val source = fileOf(uri)
  // From Android 10 an app adds its own pictures without any permission. Before
  // that it needs access to all shared storage, which Dorkroom never asks for.
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
    throw CodedException("ERR_SAVE_UNSUPPORTED", "Saving needs Android 10 or later", null)
  }
  val type = if (source.extension.lowercase() == "png") "image/png" else "image/jpeg"
  val resolver = context.contentResolver
  val values = ContentValues().apply {
    put(MediaStore.Images.Media.DISPLAY_NAME, source.name)
    put(MediaStore.Images.Media.MIME_TYPE, type)
    put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Dorkroom")
    // Hidden from other apps until the bytes are all there.
    put(MediaStore.Images.Media.IS_PENDING, 1)
  }
  val collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
  val entry = resolver.insert(collection, values)
    ?: throw CodedException("ERR_SAVE", "The gallery did not accept the photo", null)
  try {
    val output = resolver.openOutputStream(entry)
      ?: throw IllegalStateException("The gallery entry could not be opened")
    output.use { out -> source.inputStream().use { it.copyTo(out) } }
    val ready = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
    resolver.update(entry, ready, null, null)
  } catch (failure: Exception) {
    resolver.delete(entry, null, null)
    throw CodedException("ERR_SAVE", failure.message, failure)
  }
}
