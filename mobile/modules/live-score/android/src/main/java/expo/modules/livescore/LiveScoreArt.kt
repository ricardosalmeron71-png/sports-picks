package expo.modules.livescore

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Build
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Dibujos de la notificación. */
object LiveScoreArt {
  /** Ícono chico con el marcador: visitante arriba, local abajo. Blanco sobre transparente, como pide Android. */
  fun scoreIcon(context: Context, top: String, bottom: String): Bitmap {
    val size = (24 * context.resources.displayMetrics.density).toInt().coerceAtLeast(48)
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
      textAlign = Paint.Align.CENTER
    }
    val line = size * 0.47f
    listOf(top, bottom).forEachIndexed { i, text ->
      val bounds = Rect()
      paint.textScaleX = 1f
      paint.textSize = 100f
      paint.getTextBounds("0", 0, 1, bounds)
      paint.textSize = 100f * line / bounds.height()
      val width = paint.measureText(text)
      if (width > size) paint.textScaleX = size / width
      canvas.drawText(text, size / 2f, if (i == 0) line else size.toFloat(), paint)
    }
    return bitmap
  }

  /** Los dos escudos juntos, para la notificación abierta. */
  fun logos(context: Context, urls: List<String>): Bitmap? {
    if (urls.size < 2) return null
    val a = load(context, urls[0]) ?: return null
    val b = load(context, urls[1]) ?: return null
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    // Desde Android 12 el dibujo puede ser ancho; antes se recorta en cuadro
    val wide = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    val bitmap = Bitmap.createBitmap(if (wide) 256 else 192, if (wide) 144 else 192, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    if (wide) {
      canvas.drawBitmap(a, null, RectF(4f, 12f, 124f, 132f), paint)
      canvas.drawBitmap(b, null, RectF(132f, 12f, 252f, 132f), paint)
    } else {
      canvas.drawBitmap(a, null, RectF(0f, 0f, 112f, 112f), paint)
      canvas.drawBitmap(b, null, RectF(80f, 80f, 192f, 192f), paint)
    }
    return bitmap
  }

  internal fun load(context: Context, url: String): Bitmap? = try {
    val dir = File(context.cacheDir, "live-score").apply { mkdirs() }
    val file = File(dir, Integer.toHexString(url.hashCode()) + ".png")
    if (!file.exists() || file.length() == 0L) {
      val c = URL(url).openConnection() as HttpURLConnection
      c.connectTimeout = 3000
      c.readTimeout = 3000
      try {
        if (c.responseCode == 200) {
          val tmp = File.createTempFile("logo", null, dir)
          c.inputStream.use { input -> tmp.outputStream().use { input.copyTo(it) } }
          tmp.renameTo(file)
        }
      } finally {
        c.disconnect()
      }
    }
    BitmapFactory.decodeFile(file.path)
  } catch (_: Exception) {
    null
  }
}
