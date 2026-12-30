package com.pstarx.kiosk.device

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.location.LocationManager
import android.util.Log
import com.pstarx.kiosk.admin.DeviceOwner
import com.pstarx.kiosk.config.ConfigStore
import com.pstarx.kiosk.panel.PanelSync

/**
 * Localização desligada no aparelho (security.reportLocation ligado): o app religa na hora e antecipa o check-in, para
 * o painel saber. Com a restrição DISALLOW_CONFIG_LOCATION a chave já fica travada; isto cobre o que escapar dela (ex.:
 * aparelho com a configuração antiga). Broadcast implícito: registro dinâmico, enquanto o processo vive; ao subir o
 * processo confere uma vez.
 */
object LocationWatch {
    private const val TAG = "LocationWatch"
    private var registered = false
    @Volatile private var lastOn: Boolean? = null

    fun start(context: Context) {
        val ctx = context.applicationContext
        synchronized(this) {
            if (registered) return
            registered = true
        }
        ctx.registerReceiver(object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) = check(ctx, "mudou")
        }, IntentFilter(LocationManager.MODE_CHANGED_ACTION))
        check(ctx, "início")
    }

    private fun check(ctx: Context, reason: String) {
        val on = DeviceOwner.isLocationOn(ctx)
        if (!on && ConfigStore.get(ctx).config.security.reportLocation) {
            Log.i(TAG, "Localização desligada no aparelho ($reason): religando")
            DeviceOwner.ensureLocationEnabled(ctx)
        }
        val now = DeviceOwner.isLocationOn(ctx)
        // o painel fica sabendo na hora (só quando muda: religar gera outro aviso do Android)
        if (lastOn != null && lastOn != now) PanelSync.now(ctx, "localização")
        lastOn = now
    }
}
