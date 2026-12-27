package expo.modules.livescore

import org.json.JSONObject

/** Lo que se muestra del partido. Los textos llegan ya armados (del servidor o de la app). */
data class LiveScoreData(
  val id: String,
  val seq: Long,
  val state: String, // "live" | "final" | "off"
  val title: String,
  val text: String,
  val big: String,
  val sub: String,
  val chip: String, // "10-3"
  val top: String, // marcador del visitante, para el ícono chico
  val bottom: String,
  val sport: String,
  val route: String,
  val logos: List<String>
) {
  companion object {
    fun parse(json: JSONObject?): LiveScoreData? {
      val id = json?.optString("id").orEmpty()
      if (json == null || id.isEmpty()) return null
      val logos = json.optJSONArray("logos")
      return LiveScoreData(
        id = id,
        seq = json.optLong("seq", 0),
        state = json.optString("state", "live"),
        title = json.optString("title"),
        text = json.optString("text"),
        big = json.optString("big"),
        sub = json.optString("sub"),
        chip = json.optString("chip"),
        top = json.optString("top"),
        bottom = json.optString("bottom"),
        sport = json.optString("sport"),
        route = json.optString("route"),
        logos = (0 until (logos?.length() ?: 0)).map { logos!!.optString(it) }.filter { it.startsWith("https://") }.take(2)
      )
    }
  }
}
