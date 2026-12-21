package com.pstarx.kiosk.panel

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import com.pstarx.kiosk.R
import com.pstarx.kiosk.admin.DeviceOwner
import com.pstarx.kiosk.config.ConfigStore

/**
 * Contato com o painel com a tela apagada, no aparelho livre (kiosk desligado: celulares). Ali o app fica em segundo
 * plano e a economia de bateria do Android (Doze) corta a rede dele: o celular some do painel e bloqueio, alarme e
 * localização não chegam. Um serviço em primeiro plano mantém a rede.
 *
 * Com o kiosk ligado (coletores) não roda: a tela do kiosk já fica na frente.
 * Só Device Owner: o Android deixa ele iniciar o serviço em segundo plano e usar o tipo "systemExempted".
 */
class KeepAlive : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            val n = notification()
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED) else startForeground(ID, n)
            if (!active) Log.i(TAG, "Contato com a tela apagada: ligado")
            active = true
        } catch (e: Exception) {
            Log.w(TAG, "Serviço recusado pelo Android: ${e.message}")
            stopSelf()
            return START_NOT_STICKY
        }
        // recriado pelo Android sem precisar mais (kiosk ligado, desconectado do painel)
        if (!wanted(this)) stopSelf()
        return START_STICKY
    }

    override fun onDestroy() {
        if (active) Log.i(TAG, "Contato com a tela apagada: desligado")
        active = false
        super.onDestroy()
    }

    private fun notification(): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.keep_alive_channel), NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) },
        )
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_kiosk)
            .setContentTitle(getString(R.string.keep_alive_title))
            .setContentText(getString(R.string.keep_alive_text))
            .setOngoing(true)
            .build()
    }

    companion object {
        private const val TAG = "KeepAlive"
        private const val CHANNEL = "keep_alive"
        private const val ID = 41

        /** Serviço no ar: o PanelPush também faz o check-in (com a tela apagada, o alarme atrasa até ~9 min). */
        @Volatile var active = false
            private set

        private fun wanted(ctx: Context) =
            DeviceOwner.isDeviceOwner(ctx) && PanelStore.get(ctx).state.enrolled && !ConfigStore.get(ctx).config.kiosk.enabled

        /** Liga ou desliga conforme o estado do aparelho (idempotente). */
        fun update(context: Context) {
            val ctx = context.applicationContext
            val want = wanted(ctx)
            if (want == active) return
            val intent = Intent(ctx, KeepAlive::class.java)
            try {
                if (want) ctx.startForegroundService(intent) else ctx.stopService(intent)
            } catch (e: Exception) {
                Log.w(TAG, "Não foi possível ${if (want) "ligar" else "desligar"} o serviço: ${e.message}")
            }
        }

        /** Mantém o processador acordado enquanto [block] fala com o painel (só com o serviço no ar). */
        fun <T> awake(ctx: Context, block: () -> T): T {
            if (!active) return block()
            val lock = ctx.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "starx:painel")
            lock.acquire(60_000L)
            return try {
                block()
            } finally {
                if (lock.isHeld) lock.release()
            }
        }
    }
}
