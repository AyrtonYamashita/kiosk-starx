package com.pstarx.kiosk.device

import android.app.usage.NetworkStats
import android.app.usage.NetworkStatsManager
import android.annotation.SuppressLint
import android.content.Context
import android.net.ConnectivityManager
import android.os.Process
import android.os.SystemClock
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Consumo de dados do aparelho (o mesmo de Configurações → Uso de dados): por dia nos últimos 31 dias, separado em
 * dados móveis e Wi-Fi, e os apps que mais gastaram no mês. Só o Device Owner enxerga o aparelho todo
 * (NetworkStatsManager); sem ele, vem nulo. Refeito a cada 10 min (o check-in roda a cada 30 s).
 * Com dois chips, vem também os dados móveis de cada um por dia ("sims": gaveta e "days" com d e m), para o painel
 * filtrar por linha. Precisa do IMSI do chip, que o Android só entrega ao Device Owner; sem ele, "sims" fica vazio.
 */
object DataUsage {
    private const val TAG = "DataUsage"
    private const val DAYS = 31
    private const val TOP_APPS = 8
    private const val CACHE_MS = 10 * 60_000L

    @Volatile private var cache: JSONObject? = null
    @Volatile private var cachedAt = 0L

    @Synchronized
    fun snapshot(context: Context): JSONObject? {
        val now = SystemClock.elapsedRealtime()
        if (cachedAt != 0L && now - cachedAt < CACHE_MS) return cache
        cache = runCatching { collect(context) }.onFailure { Log.w(TAG, "Sem o consumo de dados: ${it.message}") }.getOrNull()
        cachedAt = now
        return cache
    }

    @Suppress("DEPRECATION") // TYPE_MOBILE/TYPE_WIFI são os tipos que o NetworkStatsManager aceita
    private fun collect(context: Context): JSONObject {
        val nsm = context.getSystemService(NetworkStatsManager::class.java)
        val now = System.currentTimeMillis()
        val day = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        val today = cal.timeInMillis
        // mais antigo primeiro
        val days = JSONArray()
        for (i in DAYS - 1 downTo 0) {
            val c = (cal.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, -i) }
            val start = c.timeInMillis
            val end = if (i == 0) now else (c.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, 1) }.timeInMillis
            days.put(
                JSONObject()
                    .put("d", day.format(c.time))
                    .put("m", total(nsm, ConnectivityManager.TYPE_MOBILE, start, end))
                    .put("w", total(nsm, ConnectivityManager.TYPE_WIFI, start, end)),
            )
        }
        val month = (cal.clone() as Calendar).apply { set(Calendar.DAY_OF_MONTH, 1) }.timeInMillis
        return JSONObject()
            .put("at", now)
            .put("today", day.format(today))
            .put("days", days)
            .put("apps", topApps(context, nsm, month, now))
            .put("sims", perSim(context, nsm, cal, now, day))
    }

    /** Dados móveis por chip, por dia (mesmos 31 dias). Só com mais de um chip: com um, é o total do aparelho. */
    @Suppress("DEPRECATION")
    @SuppressLint("MissingPermission", "HardwareIds")
    private fun perSim(context: Context, nsm: NetworkStatsManager, cal: Calendar, now: Long, day: SimpleDateFormat): JSONArray {
        val out = JSONArray()
        val subs = runCatching { context.getSystemService(SubscriptionManager::class.java)?.activeSubscriptionInfoList.orEmpty() }.getOrDefault(emptyList())
        if (subs.size < 2) return out
        val tm = context.getSystemService(TelephonyManager::class.java) ?: return out
        for (s in subs.sortedBy { it.simSlotIndex }) {
            val imsi = runCatching { tm.createForSubscriptionId(s.subscriptionId).subscriberId }.getOrNull() ?: continue
            val days = JSONArray()
            for (i in DAYS - 1 downTo 0) {
                val c = (cal.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, -i) }
                val end = if (i == 0) now else (c.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, 1) }.timeInMillis
                val m = runCatching { nsm.querySummaryForDevice(ConnectivityManager.TYPE_MOBILE, imsi, c.timeInMillis, end)?.let { it.rxBytes + it.txBytes } }.getOrNull() ?: 0L
                days.put(JSONObject().put("d", day.format(c.time)).put("m", m))
            }
            out.put(JSONObject().put("slot", s.simSlotIndex).put("days", days))
        }
        return out
    }

    private fun total(nsm: NetworkStatsManager, type: Int, start: Long, end: Long): Long =
        nsm.querySummaryForDevice(type, null, start, end)?.let { it.rxBytes + it.txBytes } ?: 0L

    /** Os apps que mais gastaram desde o dia 1º: dados móveis e Wi-Fi de cada um. */
    @Suppress("DEPRECATION")
    private fun topApps(context: Context, nsm: NetworkStatsManager, start: Long, end: Long): JSONArray {
        val byUid = HashMap<Int, LongArray>()
        for ((idx, type) in listOf(ConnectivityManager.TYPE_MOBILE, ConnectivityManager.TYPE_WIFI).withIndex()) {
            val stats = runCatching { nsm.querySummary(type, null, start, end) }.getOrNull() ?: continue
            val b = NetworkStats.Bucket()
            stats.use {
                while (it.hasNextBucket()) {
                    it.getNextBucket(b)
                    byUid.getOrPut(b.uid) { LongArray(2) }[idx] += b.rxBytes + b.txBytes
                }
            }
        }
        val pm = context.packageManager
        // vários uids do sistema viram uma linha só ("Sistema Android")
        val byName = LinkedHashMap<String, Pair<String?, LongArray>>()
        for ((uid, v) in byUid) {
            val pkg = pm.getPackagesForUid(uid)?.singleOrNull()
            val label = when {
                uid == NetworkStats.Bucket.UID_REMOVED -> "Apps removidos"
                uid == NetworkStats.Bucket.UID_TETHERING -> "Ancoragem (roteador)"
                uid == Process.SYSTEM_UID || pkg == null -> "Sistema Android"
                else -> runCatching { pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
            }
            val acc = byName.getOrPut(label) { (if (label == "Sistema Android") null else pkg) to LongArray(2) }.second
            acc[0] += v[0]
            acc[1] += v[1]
        }
        val out = JSONArray()
        byName.entries.filter { it.value.second.sum() > 0 }.sortedByDescending { it.value.second.sum() }.take(TOP_APPS).forEach { (label, pv) ->
            out.put(JSONObject().put("pkg", pv.first ?: JSONObject.NULL).put("label", label).put("m", pv.second[0]).put("w", pv.second[1]))
        }
        return out
    }
}
