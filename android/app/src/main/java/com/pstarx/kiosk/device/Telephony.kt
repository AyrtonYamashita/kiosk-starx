package com.pstarx.kiosk.device

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Chips ativos: gaveta, operadora e o número da linha. Muitos chips (Vivo, Claro) não trazem o número gravado: aí vem
 * nulo e o painel deixa digitar. Precisa de READ_PHONE_STATE e READ_PHONE_NUMBERS (o Device Owner concede).
 */
object Telephony {
    @Suppress("DEPRECATION") // SubscriptionInfo.number e line1Number: o caminho do Android 9 a 12
    @SuppressLint("MissingPermission", "HardwareIds")
    fun sims(context: Context): JSONArray {
        val out = JSONArray()
        if (context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) return out
        val sm = context.getSystemService(SubscriptionManager::class.java) ?: return out
        val tm = context.getSystemService(TelephonyManager::class.java)
        val canNumber = context.checkSelfPermission(Manifest.permission.READ_PHONE_NUMBERS) == PackageManager.PERMISSION_GRANTED
        for (s in sm.activeSubscriptionInfoList.orEmpty().sortedBy { it.simSlotIndex }) {
            val number = if (!canNumber) null else runCatching {
                val n = if (Build.VERSION.SDK_INT >= 33) sm.getPhoneNumber(s.subscriptionId) else s.number
                n?.takeIf { it.isNotBlank() } ?: tm?.createForSubscriptionId(s.subscriptionId)?.line1Number
            }.getOrNull()?.trim()?.takeIf { it.isNotBlank() }
            out.put(
                JSONObject()
                    .put("slot", s.simSlotIndex)
                    .put("carrier", s.carrierName?.toString()?.trim()?.takeIf { it.isNotBlank() } ?: s.displayName?.toString() ?: JSONObject.NULL)
                    .put("number", number ?: JSONObject.NULL),
            )
        }
        return out
    }
}
