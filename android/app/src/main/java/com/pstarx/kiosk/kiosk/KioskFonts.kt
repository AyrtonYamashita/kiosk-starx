package com.pstarx.kiosk.kiosk

import android.content.Context
import android.webkit.WebResourceResponse
import com.pstarx.kiosk.R
import java.io.InputStream

/**
 * Fontes das telas que o leitor do SSW desenha por cima da página (ssw_reader.js pede em /__starx/fonts/<arquivo> no
 * próprio endereço do SSW). Saem do APK: sem internet e sem nada indo ao SSW.
 * Sentinel MDM (leitor 2026-12-25+): Google Sans e Google Sans Code, subconjunto latino em woff2. As da identidade
 * antiga (Inter, Space Grotesk, IBM Plex Mono) ficam para os leitores anteriores que a API ainda entregue.
 */
object KioskFonts {
    const val PATH = "/__starx/fonts/"

    private class Font(val mime: String, val open: (Context) -> InputStream)

    private val FILES: Map<String, Font> = mapOf(
        "googlesans.woff2" to Font("font/woff2") { c -> c.assets.open("fonts/googlesans-latin.woff2") },
        "googlesanscode.woff2" to Font("font/woff2") { c -> c.assets.open("fonts/googlesanscode-latin.woff2") },
        "inter.ttf" to Font("font/ttf") { c -> c.resources.openRawResource(R.font.inter_variable) },
        "spacegrotesk.ttf" to Font("font/ttf") { c -> c.resources.openRawResource(R.font.spacegrotesk_variable) },
        "plexmono-regular.ttf" to Font("font/ttf") { c -> c.assets.open("fonts/plexmono-regular.ttf") },
        "plexmono-medium.ttf" to Font("font/ttf") { c -> c.assets.open("fonts/plexmono-medium.ttf") },
    )

    /** A fonte pedida, ou 404 para qualquer outro nome dentro de [PATH]. */
    fun response(ctx: Context, name: String?): WebResourceResponse {
        val font = FILES[name]
        val headers = mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "max-age=31536000")
        if (font == null) return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, "".byteInputStream())
        return WebResourceResponse(font.mime, null, 200, "OK", headers, font.open(ctx))
    }
}
