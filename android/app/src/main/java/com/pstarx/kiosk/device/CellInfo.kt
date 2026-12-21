package com.pstarx.kiosk.device

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.telephony.SubscriptionManager
import android.telephony.TelephonyCallback
import android.telephony.TelephonyDisplayInfo
import android.telephony.TelephonyManager
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Sinal dos dados móveis para o painel: geração (2G a 5G), nível do Android (0 a 4), dBm e operadora, do chip que
 * está com os dados (aparelhos com dois chips). Precisa de READ_PHONE_STATE (o Device Owner concede a si mesmo).
 */
object CellInfo {
    @SuppressLint("MissingPermission")
    fun read(ctx: Context): JSONObject {
        val base = ctx.getSystemService(TelephonyManager::class.java)
        val sub = SubscriptionManager.getDefaultDataSubscriptionId()
        val tm = if (sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID) base.createForSubscriptionId(sub) else base
        val o = JSONObject()
        // cada leitura falha isolada: sem a permissão, a operadora ainda aparece
        val type = runCatching { tm.dataNetworkType }.getOrDefault(TelephonyManager.NETWORK_TYPE_UNKNOWN)
        var gen = generation(type)
        // 5G "não autônomo" (o comum no Brasil): o Android informa LTE; o 5G só aparece no que a barra de status exibe
        if (gen == "4G" && Build.VERSION.SDK_INT >= 31 && runCatching { Api31.shows5g(tm) }.getOrDefault(false)) gen = "5G"
        o.put("generation", gen ?: JSONObject.NULL)
        val s = runCatching { tm.signalStrength }.getOrNull()
        o.put("level", s?.level ?: JSONObject.NULL)
        val dbm = if (Build.VERSION.SDK_INT >= 29) s?.cellSignalStrengths?.map { it.dbm }?.firstOrNull { it in -150..-20 } else null
        o.put("dbm", dbm ?: JSONObject.NULL)
        o.put("operator", tm.networkOperatorName?.trim()?.takeIf { it.isNotEmpty() } ?: JSONObject.NULL)
        o.put("roaming", runCatching { tm.isNetworkRoaming }.getOrDefault(false))
        return o
    }

    @Suppress("DEPRECATION")
    fun generation(type: Int): String? = when (type) {
        TelephonyManager.NETWORK_TYPE_GPRS, TelephonyManager.NETWORK_TYPE_EDGE, TelephonyManager.NETWORK_TYPE_GSM,
        TelephonyManager.NETWORK_TYPE_CDMA, TelephonyManager.NETWORK_TYPE_1xRTT, TelephonyManager.NETWORK_TYPE_IDEN -> "2G"
        TelephonyManager.NETWORK_TYPE_UMTS, TelephonyManager.NETWORK_TYPE_HSDPA, TelephonyManager.NETWORK_TYPE_HSUPA,
        TelephonyManager.NETWORK_TYPE_HSPA, TelephonyManager.NETWORK_TYPE_HSPAP, TelephonyManager.NETWORK_TYPE_TD_SCDMA,
        TelephonyManager.NETWORK_TYPE_EVDO_0, TelephonyManager.NETWORK_TYPE_EVDO_A, TelephonyManager.NETWORK_TYPE_EVDO_B,
        TelephonyManager.NETWORK_TYPE_EHRPD -> "3G"
        TelephonyManager.NETWORK_TYPE_LTE, 19 /* LTE_CA, oculto na API */ -> "4G"
        TelephonyManager.NETWORK_TYPE_NR -> "5G"
        else -> null
    }

    /** Classe à parte: os tipos do Android 12+ não existem nos coletores. */
    @android.annotation.TargetApi(31)
    private object Api31 {
        fun shows5g(tm: TelephonyManager): Boolean {
            val done = CountDownLatch(1)
            var nr = false
            val cb = object : TelephonyCallback(), TelephonyCallback.DisplayInfoListener {
                override fun onDisplayInfoChanged(info: TelephonyDisplayInfo) {
                    nr = info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_NSA ||
                        info.overrideNetworkType == TelephonyDisplayInfo.OVERRIDE_NETWORK_TYPE_NR_ADVANCED
                    done.countDown()
                }
            }
            // o Android chama uma vez logo ao registrar
            tm.registerTelephonyCallback({ it.run() }, cb)
            try {
                done.await(500, TimeUnit.MILLISECONDS)
            } finally {
                tm.unregisterTelephonyCallback(cb)
            }
            return nr
        }
    }
}
