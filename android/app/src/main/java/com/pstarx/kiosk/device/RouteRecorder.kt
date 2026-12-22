package com.pstarx.kiosk.device

import android.content.Context
import android.location.Location
import android.util.Log
import com.pstarx.kiosk.ops.OpsQueue
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Expediente da gravação da rota, como o painel manda no check-in (só para celulares). Dias 0 = domingo … 6 = sábado;
 * horário em minutos desde a meia-noite no fuso da operação (fim excluído; fim < início = passa da meia-noite e conta
 * no dia em que começou). Mesma regra do servidor (routeHistory.ts).
 */
data class RouteSchedule(val on: Boolean, val days: Set<Int>, val start: Int, val end: Int, val tz: String) {
    fun contains(ms: Long): Boolean {
        if (!on || days.isEmpty()) return false
        val cal = Calendar.getInstance(TimeZone.getTimeZone(tz)).apply { timeInMillis = ms }
        val weekday = cal.get(Calendar.DAY_OF_WEEK) - 1
        val minute = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        if (start < end) return weekday in days && minute >= start && minute < end
        if (minute >= start) return weekday in days
        return minute < end && (weekday + 6) % 7 in days
    }

    fun toJson(): JSONObject = JSONObject().put("on", on).put("days", JSONArray(days.sorted())).put("start", start).put("end", end).put("tz", tz)

    companion object {
        fun fromJson(o: JSONObject?): RouteSchedule? {
            if (o == null) return null
            val d = o.optJSONArray("days") ?: JSONArray()
            return RouteSchedule(
                on = o.optBoolean("on", false),
                days = (0 until d.length()).map { d.optInt(it, -1) }.filter { it in 0..6 }.toSet(),
                start = o.optInt("start", 0),
                end = o.optInt("end", 0),
                tz = o.optString("tz").ifBlank { TimeZone.getDefault().id },
            )
        }
    }
}

/** Uma posição do GPS/rede: t em ms (época), precisão em metros e velocidade em m/s quando o Android informa. */
data class Fix(val t: Long, val lat: Double, val lon: Double, val acc: Float?, val spd: Float?)

/**
 * Decide quais posições viram ponto da rota (sem Android: testável na JVM). Em movimento, um ponto a cada 15 s se andou
 * 25 m; parado, um a cada 5 min. Posição imprecisa (mais de 50 m) só entra como ponto de 5 min (até 200 m); salto
 * impossível (mais de 70 m/s, 250 km/h) é descartado.
 */
class RouteFilter {
    var last: Fix? = null
        private set

    fun accept(f: Fix): Boolean {
        val acc = f.acc ?: 0f
        if (acc > MAX_ACC_M) return false
        val prev = last
        val ok = when {
            prev == null -> true
            f.t <= prev.t -> false
            else -> {
                val dt = f.t - prev.t
                val d = distanceM(prev.lat, prev.lon, f.lat, f.lon)
                when {
                    dt < STATIONARY_MS && d / (dt / 1000.0) > MAX_SPEED_MPS -> false
                    acc <= GOOD_ACC_M && dt >= MOVING_MS && d >= MOVING_M -> true
                    dt >= STATIONARY_MS -> true
                    else -> false
                }
            }
        }
        if (ok) last = f
        return ok
    }

    companion object {
        const val MOVING_MS = 15_000L
        const val MOVING_M = 25.0
        const val STATIONARY_MS = 5 * 60_000L
        const val GOOD_ACC_M = 50f
        const val MAX_ACC_M = 200f
        const val MAX_SPEED_MPS = 70.0

        /** Distância em metros (haversine). */
        fun distanceM(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
            val r = 6_371_000.0
            val dLat = Math.toRadians(lat2 - lat1)
            val dLon = Math.toRadians(lon2 - lon1)
            val a = sin(dLat / 2).pow(2) + cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
            return 2 * r * asin(sqrt(a))
        }
    }
}

/**
 * Histórico de rotas (celulares): no expediente que o painel define, guarda as posições numa fila no disco e manda no
 * check-in até o painel confirmar (`routeUpTo`). Fora do expediente, nada é gravado e o GPS volta ao ritmo de sempre
 * (só a última posição, a cada minuto). Só grava com a localização ligada no perfil.
 */
object RouteRecorder {
    private const val TAG = "RouteRecorder"
    private const val PREFS = "route"
    private const val MAX_POINTS = 20_000 // ~3 dias de expediente sem rede
    private const val SEND_MAX = 1000

    private val filter = RouteFilter()
    @Volatile private var queue: OpsQueue? = null
    @Volatile private var schedule: RouteSchedule? = null
    @Volatile private var loaded = false

    private fun queue(ctx: Context): OpsQueue = queue ?: synchronized(this) {
        queue ?: OpsQueue(File(ctx.applicationContext.filesDir, "route.jsonl"), MAX_POINTS).also { queue = it }
    }

    private fun schedule(ctx: Context): RouteSchedule? {
        if (!loaded) {
            schedule = runCatching {
                ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("schedule", null)?.let { RouteSchedule.fromJson(JSONObject(it)) }
            }.getOrNull()
            loaded = true
        }
        return schedule
    }

    /** Agora é expediente e a localização está ligada? */
    fun recording(ctx: Context, now: Long = System.currentTimeMillis()): Boolean =
        LocationTracker.enabled && schedule(ctx)?.contains(now) == true

    /** Expediente recebido no check-in (null = coletor, não grava). */
    fun onSchedule(ctx: Context, json: JSONObject?) {
        val next = RouteSchedule.fromJson(json)
        if (next != schedule(ctx)) {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("schedule", next?.toJson()?.toString()).apply()
            schedule = next
            Log.i(TAG, "Expediente da rota: ${next ?: "não grava"}")
        }
        refresh(ctx)
    }

    /** Ajusta o ritmo do GPS conforme o expediente (chamado a cada check-in, que roda a cada 30 s). */
    fun refresh(ctx: Context) = LocationTracker.setFast(ctx, recording(ctx))

    /** Toda posição que o Android entrega passa aqui. */
    fun onLocation(ctx: Context, loc: Location) {
        if (!recording(ctx, loc.time)) return
        val f = Fix(loc.time, loc.latitude, loc.longitude, if (loc.hasAccuracy()) loc.accuracy else null, if (loc.hasSpeed()) loc.speed else null)
        if (!filter.accept(f)) return
        val o = JSONObject().put("id", f.t.toString()).put("t", f.t).put("lat", f.lat).put("lon", f.lon)
        f.acc?.let { o.put("acc", Math.round(it * 10) / 10.0) }
        f.spd?.let { o.put("spd", Math.round(it * 10) / 10.0) }
        runCatching { queue(ctx).add(listOf(o)) }.onFailure { Log.w(TAG, "Falha ao guardar o ponto: ${it.message}") }
    }

    /** Pontos para o check-in (os mais antigos primeiro); null se não há. */
    fun pending(ctx: Context): JSONArray? {
        val q = queue(ctx)
        if (q.size == 0) return null
        val arr = JSONArray()
        q.peek(SEND_MAX).forEach { p -> arr.put(JSONObject(p.toString()).apply { remove("id") }) }
        return arr
    }

    /** O painel guardou tudo até `upTo` (inclusive): sai da fila. */
    fun ack(ctx: Context, upTo: Long) {
        if (upTo <= 0) return
        val q = queue(ctx)
        q.remove(q.peek(SEND_MAX).filter { it.optLong("t") <= upTo }.map { it.optString("id") })
    }
}
