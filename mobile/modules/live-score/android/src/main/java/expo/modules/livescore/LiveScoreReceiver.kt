package expo.modules.livescore

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** "Dejar de seguir", o deslizar la notificación para quitarla. */
class LiveScoreReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.data?.schemeSpecificPart ?: return
    if (intent.action == LiveScoreNotifier.ACTION_DISMISSED) {
      // También llega cuando caduca sola por falta de datos: en ese caso se sigue el partido
      val age = System.currentTimeMillis() - LiveScoreStore(context).postedAt(id)
      if (age >= LiveScoreNotifier.TIMEOUT - 5_000) return
    }
    LiveScoreNotifier(context).stop(id)
  }
}
