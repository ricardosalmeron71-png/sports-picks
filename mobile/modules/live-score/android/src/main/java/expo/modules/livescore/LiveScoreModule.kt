package expo.modules.livescore

import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class LiveScoreModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LiveScore")

    /** Android 16+: si el teléfono sabe mostrar la pastilla, y si la app tiene permiso de usarla. */
    Function("support") {
      mapOf("chip" to (Build.VERSION.SDK_INT >= 36), "allowed" to LiveScoreNotifier(context).canPromote())
    }

    AsyncFunction("show") { json: String ->
      LiveScoreData.parse(JSONObject(json))?.let { LiveScoreNotifier(context).show(it) } ?: false
    }

    /** Vuelve a permitir un partido que se había quitado. */
    Function("allow") { id: String -> LiveScoreStore(context).clearStopped(id) }

    Function("stop") { id: String -> LiveScoreNotifier(context).stop(id) }

    /** Partidos quitados desde la notificación. */
    Function("stopped") {
      LiveScoreStore(context).run {
        prune()
        stopped()
      }
    }

    Function("openSettings") {
      val app = { action: String ->
        Intent(action).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(app("android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS"))
      } catch (_: Exception) {
        context.startActivity(app(Settings.ACTION_APP_NOTIFICATION_SETTINGS))
      }
    }
  }
}
