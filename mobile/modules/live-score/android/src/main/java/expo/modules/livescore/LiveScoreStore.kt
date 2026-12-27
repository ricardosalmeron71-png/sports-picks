package expo.modules.livescore

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit

/** Memoria chica del teléfono: qué partidos se dejaron de seguir y cuál fue el último aviso mostrado. */
class LiveScoreStore(context: Context) {
  private val prefs: SharedPreferences = context.applicationContext.getSharedPreferences("live_score", Context.MODE_PRIVATE)

  /** Los que se quitaron desde la notificación; la app avisa al servidor cuando se abre. */
  fun stopped(): List<String> = keys(STOP)

  fun isStopped(id: String) = prefs.contains(STOP + id)

  fun markStopped(id: String) = prefs.edit {
    putLong(STOP + id, System.currentTimeMillis())
    remove(SEQ + id)
    remove(POST + id)
  }

  fun clearStopped(id: String) = prefs.edit {
    remove(STOP + id)
    remove(SEQ + id)
  }

  /** Falso si llegó tarde (ya se mostró uno más nuevo). */
  fun accept(id: String, seq: Long): Boolean {
    if (seq < prefs.getLong(SEQ + id, 0)) return false
    prefs.edit { putLong(SEQ + id, seq) }
    return true
  }

  fun markPosted(id: String) = prefs.edit { putLong(POST + id, System.currentTimeMillis()) }

  fun postedAt(id: String) = prefs.getLong(POST + id, 0)

  /** Olvida lo de hace más de dos días. */
  fun prune() {
    val old = System.currentTimeMillis() - 2 * 86_400_000L
    prefs.edit {
      for ((key, value) in prefs.all) if (value is Long && value < old && !key.startsWith(SEQ)) {
        remove(key)
        remove(SEQ + key.substringAfter(':'))
      }
    }
  }

  private fun keys(prefix: String) = prefs.all.keys.filter { it.startsWith(prefix) }.map { it.removePrefix(prefix) }

  private companion object {
    const val STOP = "stop:"
    const val SEQ = "seq:"
    const val POST = "post:"
  }
}
