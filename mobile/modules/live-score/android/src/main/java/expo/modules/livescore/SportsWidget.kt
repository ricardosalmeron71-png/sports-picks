package expo.modules.livescore

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Widget "Mis juegos". Los textos llegan ya armados de la función `widget` de Supabase.
 * Se actualiza cada 30 min (Android), cada 5 min con el teléfono en uso si hay un juego en vivo,
 * con cada mensaje del marcador en vivo, al abrir la app y con el botón ↻.
 */
class SportsWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = later(context, 0)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = later(context, 60_000)

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_REFRESH) later(context, 0) else super.onReceive(context, intent)
  }

  override fun onDisabled(context: Context) = alarms(context).cancel(refreshIntent(context))

  private fun later(context: Context, minAge: Long) {
    val pending: PendingResult? = goAsync()
    worker.execute {
      try {
        refresh(context.applicationContext, minAge)
      } finally {
        pending?.finish()
      }
    }
  }

  companion object {
    const val ACTION_REFRESH = "expo.modules.livescore.WIDGET_REFRESH"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    private const val WHITE = 0xFFF4F6FB.toInt()
    private const val DIM = 0xFF9AA4BF.toInt()
    private const val CYAN = 0xFF22D3EE.toInt()
    private const val RED = 0xFFEF4444.toInt()
    private val worker = Executors.newSingleThreadExecutor()

    private fun prefs(context: Context) = context.getSharedPreferences("sports_widget", Context.MODE_PRIVATE)
    private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)

    fun ids(context: Context): IntArray =
      AppWidgetManager.getInstance(context)?.getAppWidgetIds(ComponentName(context, SportsWidget::class.java)) ?: IntArray(0)

    fun setUrl(context: Context, url: String) {
      val app = context.applicationContext
      val p = prefs(app)
      if (url.isEmpty()) p.edit().clear().apply()
      else if (url.startsWith("https://")) p.edit().putString("url", url).apply()
      worker.execute { refresh(app, 0) }
    }

    fun pin(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
      val manager = AppWidgetManager.getInstance(context) ?: return false
      return manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(ComponentName(context, SportsWidget::class.java), null, null)
    }

    /** Llamar fuera del hilo principal. Con datos de hace menos de `minAge` solo vuelve a dibujar. */
    @Synchronized
    fun refresh(context: Context, minAge: Long) {
      try {
        val ids = ids(context)
        if (ids.isEmpty()) return
        val p = prefs(context)
        val url = p.getString("url", null)
        var ok = true
        if (url != null && System.currentTimeMillis() - p.getLong("at", 0) >= minAge) {
          val feed = download(url)
          ok = feed != null
          if (feed != null) p.edit().putString("feed", feed).putLong("at", System.currentTimeMillis()).apply()
        }
        val feed = p.getString("feed", null)?.let { JSONObject(it) }
        val games = feed?.optJSONArray("games")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } }.orEmpty()
        val logos = logos(context, games)
        val manager = AppWidgetManager.getInstance(context)
        for (id in ids) manager.updateAppWidget(id, render(context, feed, games, logos, manager.getAppWidgetOptions(id), url != null, ok))
        // RTC sin despertar el teléfono: si la pantalla está apagada, espera a que se use y no gasta batería
        if (url != null) {
          val wait = (if (ok) feed?.optLong("next", 1800) ?: 1800 else 600).coerceIn(120, 1800) * 1000
          alarms(context).set(AlarmManager.RTC, System.currentTimeMillis() + wait, refreshIntent(context))
        }
      } catch (e: Exception) {
        android.util.Log.w("SportsWidget", "No se pudo actualizar", e)
      }
    }

    private fun download(url: String): String? = try {
      val c = URL(url).openConnection() as HttpURLConnection
      c.connectTimeout = 4000
      c.readTimeout = 5000
      try {
        val body = if (c.responseCode == 200) c.inputStream.bufferedReader().use { it.readText() } else null
        body?.takeIf { JSONObject(it).has("games") }
      } finally {
        c.disconnect()
      }
    } catch (_: Exception) {
      null
    }

    private fun logos(context: Context, games: List<JSONObject>): Map<String, Bitmap> {
      val urls = games.flatMap { g -> listOf("a", "b").mapNotNull { g.optJSONObject(it)?.optString("l") } }.filter { it.startsWith("https://") }.distinct()
      if (urls.isEmpty()) return emptyMap()
      val pool = Executors.newFixedThreadPool(6)
      try {
        val jobs = urls.map { u -> u to pool.submit<Bitmap?> { LiveScoreArt.load(context, u) } }
        val end = System.currentTimeMillis() + 5000
        return jobs.mapNotNull { (u, f) ->
          try {
            f.get((end - System.currentTimeMillis()).coerceAtLeast(1), TimeUnit.MILLISECONDS)?.let { u to it }
          } catch (_: Exception) {
            null
          }
        }.toMap()
      } finally {
        pool.shutdownNow()
      }
    }

    internal fun render(
      context: Context, feed: JSONObject?, games: List<JSONObject>, logos: Map<String, Bitmap>, size: Bundle?, linked: Boolean, ok: Boolean
    ): RemoteViews {
      val v = RemoteViews(context.packageName, R.layout.sports_widget)
      val width = size?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)?.takeIf { it > 0 } ?: 300
      val height = size?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)?.takeIf { it > 0 } ?: 120
      v.setTextViewText(R.id.widget_title, "🏆 " + (feed?.optString("title") ?: "Sports Picks"))
      v.setTextViewText(R.id.widget_time, feed?.optString("at").orEmpty().let { if (ok || it.isEmpty()) it else "⚠ $it" })
      v.setViewVisibility(R.id.widget_time, if (width < 200) View.GONE else View.VISIBLE)
      v.setOnClickPendingIntent(R.id.widget_refresh, refreshIntent(context))
      open(context, "")?.let { v.setOnClickPendingIntent(R.id.widget_root, it) }
      v.removeAllViews(R.id.widget_rows)
      v.setViewVisibility(R.id.widget_rows, if (games.isEmpty()) View.GONE else View.VISIBLE)
      v.setViewVisibility(R.id.widget_empty, if (games.isEmpty()) View.VISIBLE else View.GONE)
      v.setTextViewText(R.id.widget_empty, when {
        !linked -> "Abre Sports Picks e inicia sesión para ver tus juegos aquí."
        feed == null -> "Sin conexión. Toca ↻ para intentar de nuevo."
        else -> "No hay juegos próximos. Sigue a tus equipos en la app."
      })
      if (games.isEmpty()) return v
      if (width < 200) v.addView(R.id.widget_rows, big(context, games[0], logos))
      else games.take(((height - 44) / 32).coerceIn(1, 8)).forEach { v.addView(R.id.widget_rows, row(context, it, logos)) }
      return v
    }

    private fun row(context: Context, g: JSONObject, logos: Map<String, Bitmap>): RemoteViews {
      val v = RemoteViews(context.packageName, R.layout.sports_widget_row)
      val a = g.optJSONObject("a")
      val b = g.optJSONObject("b")
      if (a == null || b == null) {
        for (id in listOf(R.id.row_logo_a, R.id.row_logo_b, R.id.row_score_a, R.id.row_score_b, R.id.row_mid, R.id.row_name_b)) v.setViewVisibility(id, View.GONE)
        v.setTextViewText(R.id.row_name_a, g.optString("emoji") + " " + g.optString("name"))
      } else {
        side(v, g, a, logos, R.id.row_logo_a, R.id.row_name_a, R.id.row_score_a)
        side(v, g, b, logos, R.id.row_logo_b, R.id.row_name_b, R.id.row_score_b)
        v.setTextViewText(R.id.row_mid, if (a.optString("s").isNotEmpty()) "-" else if (g.optString("league") in listOf("ufc", "boxing")) "vs" else "@")
      }
      detail(v, g, R.id.row_detail, "")
      open(context, g.optString("route"))?.let { v.setOnClickPendingIntent(R.id.row_root, it) }
      return v
    }

    private fun big(context: Context, g: JSONObject, logos: Map<String, Bitmap>): RemoteViews {
      val v = RemoteViews(context.packageName, R.layout.sports_widget_big)
      val a = g.optJSONObject("a")
      val b = g.optJSONObject("b")
      val sides = a != null && b != null
      for (id in listOf(R.id.big_a, R.id.big_b)) v.setViewVisibility(id, if (sides) View.VISIBLE else View.GONE)
      v.setViewVisibility(R.id.big_name, if (sides) View.GONE else View.VISIBLE)
      v.setTextViewText(R.id.big_name, g.optString("name"))
      if (a != null && b != null) {
        side(v, g, a, logos, R.id.big_logo_a, R.id.big_name_a, R.id.big_score_a)
        side(v, g, b, logos, R.id.big_logo_b, R.id.big_name_b, R.id.big_score_b)
      }
      detail(v, g, R.id.big_detail, g.optString("emoji") + " ")
      open(context, g.optString("route"))?.let { v.setOnClickPendingIntent(R.id.big_root, it) }
      return v
    }

    private fun side(v: RemoteViews, g: JSONObject, side: JSONObject, logos: Map<String, Bitmap>, logo: Int, name: Int, score: Int) {
      val color = if (g.optString("state") == "final" && !side.optBoolean("w")) DIM else WHITE
      val image = logos[side.optString("l")]
      v.setViewVisibility(logo, if (image == null) View.GONE else View.VISIBLE)
      if (image != null) v.setImageViewBitmap(logo, image)
      v.setTextViewText(name, side.optString("n"))
      v.setTextColor(name, color)
      v.setViewVisibility(score, if (side.optString("s").isEmpty()) View.GONE else View.VISIBLE)
      v.setTextViewText(score, side.optString("s"))
      v.setTextColor(score, color)
    }

    private fun detail(v: RemoteViews, g: JSONObject, id: Int, prefix: String) {
      val state = g.optString("state")
      v.setTextViewText(id, prefix + (if (state == "live") "● " else "") + g.optString("detail"))
      v.setTextColor(id, when (state) { "live" -> RED; "pre" -> CYAN; else -> DIM })
    }

    private fun open(context: Context, route: String): PendingIntent? {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
      if (route.startsWith("/")) {
        launch.action = Intent.ACTION_VIEW
        launch.data = Uri.parse("sportspicks://$route")
      }
      return PendingIntent.getActivity(context, ("widget$route").hashCode(), launch, FLAGS)
    }

    private fun refreshIntent(context: Context): PendingIntent =
      PendingIntent.getBroadcast(context, 1, Intent(context, SportsWidget::class.java).setAction(ACTION_REFRESH), FLAGS)
  }
}
