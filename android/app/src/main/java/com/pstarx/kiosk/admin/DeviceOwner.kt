package com.pstarx.kiosk.admin

import android.Manifest
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.os.Build
import android.util.Log

object DeviceOwner {
    private const val TAG = "DeviceOwner"

    fun dpm(context: Context): DevicePolicyManager = context.getSystemService(DevicePolicyManager::class.java)

    fun isDeviceOwner(context: Context): Boolean = dpm(context).isDeviceOwnerApp(context.packageName)

    /** Permissões de runtime que o app usa (serial/IMEI, SSID). Device Owner concede sem interação. */
    private val SELF_PERMISSIONS = buildList {
        add(Manifest.permission.READ_PHONE_STATE)
        // número da linha do chip (painel → Aparelho)
        add(Manifest.permission.READ_PHONE_NUMBERS)
        add(Manifest.permission.ACCESS_FINE_LOCATION)
        add(Manifest.permission.ACCESS_COARSE_LOCATION)
        // localização também com outro app na frente (modo app único)
        if (Build.VERSION.SDK_INT >= 29) add(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
    }

    /**
     * Localização ligada: sem ela o Android não informa o nome da rede Wi-Fi (SSID), que aparece no painel e na barra
     * do rodapé. Device Owner liga sem pedir nada na tela.
     */
    fun ensureLocationEnabled(context: Context) {
        if (!isDeviceOwner(context)) return
        if (isLocationOn(context)) return
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                dpm(context).setLocationEnabled(AdminReceiver.component(context), true)
            } else {
                // Android 9/10: setLocationEnabled não existe; LOCATION_MODE é permitido ao Device Owner. A trava da
                // chave (DISALLOW_CONFIG_LOCATION) pode barrar a mudança: sai por um instante e volta.
                val admin = AdminReceiver.component(context)
                val locked = dpm(context).getUserRestrictions(admin).getBoolean(android.os.UserManager.DISALLOW_CONFIG_LOCATION)
                if (locked) dpm(context).clearUserRestriction(admin, android.os.UserManager.DISALLOW_CONFIG_LOCATION)
                try {
                    @Suppress("DEPRECATION")
                    dpm(context).setSecureSetting(
                        admin,
                        android.provider.Settings.Secure.LOCATION_MODE,
                        android.provider.Settings.Secure.LOCATION_MODE_HIGH_ACCURACY.toString(),
                    )
                } finally {
                    if (locked) dpm(context).addUserRestriction(admin, android.os.UserManager.DISALLOW_CONFIG_LOCATION)
                }
            }
            Log.i(TAG, "Localização ligada (nome da rede Wi-Fi)")
        } catch (e: Exception) {
            Log.w(TAG, "Não foi possível ligar a localização: ${e.message}")
        }
    }

    /** Localização do Android ligada (a chave da barra de atalhos)? */
    fun isLocationOn(context: Context): Boolean =
        runCatching { context.getSystemService(android.location.LocationManager::class.java).isLocationEnabled }.getOrDefault(true)

    fun grantSelfPermissions(context: Context) {
        if (!isDeviceOwner(context)) return
        val dpm = dpm(context)
        val admin = AdminReceiver.component(context)
        for (perm in SELF_PERMISSIONS) {
            try {
                // já concedida: não repete. A cada concessão de localização o Android 12+ avisa na tela, com som, que
                // "o administrador de TI permitiu o acesso à localização" (e isto roda a cada app instalado/atualizado)
                if (dpm.getPermissionGrantState(admin, context.packageName, perm) == DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED) continue
                dpm.setPermissionGrantState(admin, context.packageName, perm, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
            } catch (e: Exception) {
                Log.w(TAG, "Não foi possível conceder $perm: ${e.message}")
            }
        }
    }
}
