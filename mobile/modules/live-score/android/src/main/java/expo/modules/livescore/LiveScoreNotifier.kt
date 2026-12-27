package expo.modules.livescore

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat

/**
 * Marcador en vivo en la barra de arriba.
 * Android 16+: pastilla con el marcador ("Live Update"). Antes: el marcador dibujado como ícono de la notificación.
 */
class LiveScoreNotifier(private val context: Context) {
  private val manager = NotificationManagerCompat.from(context)
  private val store = LiveScoreStore(context)

  /** Llamar fuera del hilo principal: puede bajar los escudos. Devuelve si quedó a la vista. */
  @Synchronized
  fun show(data: LiveScoreData): Boolean {
    if (store.isStopped(data.id) || !store.accept(data.id, data.seq)) return false
    if (data.state == "off") {
      manager.cancel(TAG, idOf(data.id))
      return false
    }
    if (!canNotify()) return false
    ensureChannel()
    val logos = LiveScoreArt.logos(context, data.logos)
    val live = data.state == "live"
    val wantsChip = live && canPromote()
    post(data, build(data, logos, live, wantsChip))
    // Si el teléfono no concedió la pastilla, el marcador va en el ícono
    if (wantsChip && !isPromoted(data.id)) post(data, build(data, logos, live, false))
    return true
  }

  fun stop(id: String) {
    store.markStopped(id)
    manager.cancel(TAG, idOf(id))
  }

  fun canPromote(): Boolean = Build.VERSION.SDK_INT >= 36 && manager.canPostPromotedNotifications()

  private fun canNotify() = manager.areNotificationsEnabled() && (
    Build.VERSION.SDK_INT < 33 ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    )

  @SuppressLint("MissingPermission")
  private fun post(data: LiveScoreData, notification: Notification) {
    manager.notify(TAG, idOf(data.id), notification)
    store.markPosted(data.id)
  }

  internal fun build(data: LiveScoreData, logos: android.graphics.Bitmap?, live: Boolean, chip: Boolean): Notification {
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setContentTitle(data.title)
      .setContentText(data.text)
      .setSubText(data.sub.ifEmpty { null })
      .setStyle(NotificationCompat.BigTextStyle().bigText(data.big.ifEmpty { data.text }))
      .setColor(0xFF22D3EE.toInt())
      .setGroup("live_" + data.id)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(open(data))
    if (logos != null) builder.setLargeIcon(logos)
    val score = data.top.isNotEmpty() && data.bottom.isNotEmpty()
    if (live && !chip && score) builder.setSmallIcon(IconCompat.createWithBitmap(LiveScoreArt.scoreIcon(context, data.top, data.bottom)))
    else builder.setSmallIcon(sportIcon(data.sport))

    if (live) {
      builder.setOngoing(true)
        .setCategory(NotificationCompat.CATEGORY_STATUS)
        .setTimeoutAfter(TIMEOUT) // si dejan de llegar datos, no se queda un marcador viejo
        .setDeleteIntent(stopIntent(data.id, ACTION_DISMISSED))
        .addAction(0, "Dejar de seguir", stopIntent(data.id, ACTION_STOP))
      if (chip) builder.setRequestPromotedOngoing(true).setShortCriticalText(data.chip)
    } else {
      builder.setAutoCancel(true).setTimeoutAfter(FINAL_TIMEOUT)
    }
    return builder.build()
  }

  private fun isPromoted(id: String): Boolean {
    if (Build.VERSION.SDK_INT < 36) return false
    val system = context.getSystemService(NotificationManager::class.java)
    // Tarda un instante en aparecer en la lista
    repeat(5) {
      val shown = system.activeNotifications.find { it.tag == TAG && it.id == idOf(id) }
      if (shown != null) return shown.notification.flags and Notification.FLAG_PROMOTED_ONGOING != 0
      Thread.sleep(60)
    }
    return true
  }

  private fun open(data: LiveScoreData): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    if (data.route.startsWith("/")) {
      launch.action = Intent.ACTION_VIEW
      launch.data = Uri.parse("sportspicks://" + data.route)
    }
    return PendingIntent.getActivity(context, idOf(data.id), launch, FLAGS)
  }

  private fun stopIntent(id: String, action: String): PendingIntent {
    val intent = Intent(context, LiveScoreReceiver::class.java).setAction(action).setData(Uri.parse("livescore:$id"))
    return PendingIntent.getBroadcast(context, 0, intent, FLAGS)
  }

  private fun sportIcon(sport: String) = when (sport) {
    "basketball" -> R.drawable.ic_live_basketball
    "baseball" -> R.drawable.ic_live_baseball
    else -> R.drawable.ic_live_football
  }

  private fun ensureChannel() = manager.createNotificationChannel(
    // Importancia normal pero sin sonido: así el ícono sí sale en la barra
    NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
      .setName("Marcador en la barra de arriba")
      .setDescription("El partido que sigues en vivo, sin sonido")
      .setSound(null, null)
      .setVibrationEnabled(false)
      .setLightsEnabled(false)
      .setShowBadge(false)
      .build()
  )

  companion object {
    const val TAG = "live_score"
    const val CHANNEL = "live_score"
    const val ACTION_STOP = "expo.modules.livescore.STOP"
    const val ACTION_DISMISSED = "expo.modules.livescore.DISMISSED"
    const val TIMEOUT = 30 * 60_000L
    const val FINAL_TIMEOUT = 2 * 3600_000L
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    fun idOf(id: String) = id.hashCode()
  }
}
