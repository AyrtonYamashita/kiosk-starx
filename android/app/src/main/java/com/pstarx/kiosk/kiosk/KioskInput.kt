package com.pstarx.kiosk.kiosk

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.WebView

/**
 * Teclado e bipador no site do kiosk (assets/kiosk_input.js): a página pede, o app faz no WebView.
 *
 *  - enter: Enter de verdade no campo focado (leitura do bipador que chegou sem o Enter).
 *  - hideKeyboard / showKeyboard: fecha o teclado (toque fora do campo) ou abre (toque no campo que estava sem teclado).
 *
 * Nada aqui lê ou envia dados da página; vale em qualquer site do modo site.
 */
object KioskInput {
    const val JS_NAME = "StarXInput"
    private const val TAG = "KioskInput"
    private val main = Handler(Looper.getMainLooper())

    fun script(ctx: Context): String = cached ?: ctx.assets.open("kiosk_input.js").bufferedReader().use { it.readText() }.also { cached = it }
    @Volatile private var cached: String? = null

    /** Fecha o teclado do WebView (sem tirar o foco do campo: o bipador continua escrevendo nele). */
    fun hide(view: WebView) {
        view.context.getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(view.windowToken, 0)
    }

    class Bridge(private val view: () -> WebView?) {
        @JavascriptInterface
        fun enter() {
            main.post {
                val wv = view() ?: return@post
                Log.i(TAG, "Leitura sem Enter: Enter de reserva")
                val t = SystemClock.uptimeMillis()
                if (!wv.hasFocus()) wv.requestFocus()
                wv.dispatchKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER, 0))
                wv.dispatchKeyEvent(KeyEvent(t, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ENTER, 0))
            }
        }

        @JavascriptInterface
        fun hideKeyboard() {
            main.post { view()?.let { hide(it) } }
        }

        @JavascriptInterface
        fun showKeyboard() {
            main.post {
                val wv = view() ?: return@post
                if (!wv.hasFocus()) wv.requestFocus()
                wv.context.getSystemService(InputMethodManager::class.java)?.showSoftInput(wv, 0)
            }
        }
    }
}
