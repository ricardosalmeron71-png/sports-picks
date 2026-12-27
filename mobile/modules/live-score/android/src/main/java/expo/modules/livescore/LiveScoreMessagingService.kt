package expo.modules.livescore

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import org.json.JSONObject

/** Los mensajes con `liveScore` actualizan el marcador y el widget (aunque la app esté cerrada); el resto sigue con expo-notifications. */
class LiveScoreMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val score = liveScore(remoteMessage.data)
    if (score == null) {
      super.onMessageReceived(remoteMessage)
      return
    }
    try {
      LiveScoreNotifier(applicationContext).show(score)
    } catch (e: Exception) {
      android.util.Log.w("LiveScore", "No se pudo mostrar el marcador", e)
    }
    // Ya que llegó una novedad, el widget también se pone al día
    SportsWidget.refresh(applicationContext, minAge = 20_000)
  }

  companion object {
    /** Expo manda `data` como texto JSON en la clave "body". */
    fun liveScore(data: Map<String, String>): LiveScoreData? = try {
      data["body"]?.let { LiveScoreData.parse(JSONObject(it).optJSONObject("liveScore")) }
    } catch (_: Exception) {
      null
    }
  }
}
