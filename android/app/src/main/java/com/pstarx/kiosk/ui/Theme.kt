package com.pstarx.kiosk.ui

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.widget.TextView

/**
 * Tokens do design system: identidade visual Starx (starx-kiosk-brand/BRAND.md; mesmos valores do painel em
 * web/src/app/tokens.css, modo claro). Neutros em azul-ardósia, um só azul de ação (#0284C7; #16B4F8 no escuro), escuro azul-marinho (#0A0F1A, nunca preto).
 * Títulos e marca = Space Grotesk; texto = Inter; dado de máquina = IBM Plex Mono.
 * Nada de cor literal fora daqui (res/values/colors.xml espelha estes valores para o tema XML).
 */
object Theme {
    // ---------------------------------------------------------------- neutros (claro)
    val INK = Color.parseColor("#0F2A3A")
    val MID = Color.parseColor("#3B5567")
    val SOFT = Color.parseColor("#566E80")
    val FAINT = Color.parseColor("#94A3B8") // só decorativo, nunca texto
    val MUTED = Color.parseColor("#A9BFCC") // só decorativo
    val LINE = Color.parseColor("#D3E2EB")
    val RULE = Color.parseColor("#DCE8EF")
    val SUBTLE = Color.parseColor("#E1ECF3")
    val CANVAS = Color.parseColor("#FCFCFC")
    /** cards e menus (30%); campos e botões secundários dentro deles usam CANVAS */
    val SURFACE = Color.parseColor("#EBF3F7")
    /** borda de campo: 3:1 contra canvas e card (a LINE é só divisória) */
    val FIELD_LINE = Color.parseColor("#6F8797")
    /** texto e polegar sobre o azul de ação */
    val ON_BLUE = Color.WHITE

    // ---------------------------------------------------------------- semânticas: base · deep · tint · edge
    /** Interação e marca (o único acento). */
    val BLUE = Color.parseColor("#0284C7")
    val BLUE_DEEP = Color.parseColor("#0369A1")
    val BLUE_PRESS = BLUE_DEEP
    val BLUE_TINT = Color.parseColor("#D6EAF5")
    val BLUE_EDGE = Color.parseColor("#B9DBEE")
    /** O azul de ação sobre fundo escuro (clareia no escuro). */
    val BLUE_SOFT = Color.parseColor("#16B4F8")

    // base = ponto de estado (sempre com texto ao lado); deep = texto
    val GOOD = Color.parseColor("#16A34A")
    val GOOD_DEEP = Color.parseColor("#14532D")
    val GOOD_TINT = Color.parseColor("#DCFCE7")
    val GOOD_EDGE = Color.parseColor("#BBF7D0")

    val WARN = Color.parseColor("#D97706")
    val WARN_DEEP = Color.parseColor("#78350F")
    val WARN_TINT = Color.parseColor("#FEF3C7")
    val WARN_EDGE = Color.parseColor("#FDE68A")

    val BAD = Color.parseColor("#DC2626")
    val BAD_DEEP = Color.parseColor("#7F1D1D")
    val BAD_TINT = Color.parseColor("#FEE2E2")
    val BAD_EDGE = Color.parseColor("#FECACA")

    // ---------------------------------------------------------------- superfícies escuras (tela do kiosk, rodapé)
    val NIGHT = Color.parseColor("#0A0F1A")
    val NIGHT_SURFACE = Color.parseColor("#131C2E")
    val NIGHT_LINE = Color.parseColor("#22304A")
    val NIGHT_INK = Color.parseColor("#F1F5F9")
    val NIGHT_SOFT = Color.parseColor("#8FA0B8")
    /** Acento sobre as superfícies escuras (tela do kiosk, rodapé). */
    val NIGHT_ACCENT = Color.parseColor("#16B4F8")

    // ---------------------------------------------------------------- medidas (dp)
    const val R_BAR = 2
    const val R_CHIP = 5
    const val R_NAV = 7
    const val R_FIELD = 8
    const val R_CARD = 10
    const val R_PILL = 20
    const val CONTROL = 40 // campo/botão: 34 no console; 40 no toque (alvo mínimo do PWA é 44 com a margem)
    const val HEADER = 48
    const val FOOTER = 28

    // ---------------------------------------------------------------- tipografia

    enum class Font { SANS, DISPLAY, MONO }

    private val cache = HashMap<String, Typeface>()

    /** Inter (texto) ou Space Grotesk (títulos), variáveis no eixo wght, ou IBM Plex Mono 400/500 (dado de máquina: IP, SSID, %, hora). */
    fun typeface(ctx: Context, font: Font, weight: Int): Typeface {
        val key = "$font$weight"
        return synchronized(cache) {
            cache.getOrPut(key) {
                runCatching {
                    when (font) {
                        // res/font/inter.xml e space_grotesk.xml: um arquivo variável cada, com os pesos usados
                        Font.SANS -> Typeface.create(ctx.resources.getFont(com.pstarx.kiosk.R.font.inter), weight, false)
                        Font.DISPLAY -> Typeface.create(ctx.resources.getFont(com.pstarx.kiosk.R.font.space_grotesk), weight, false)
                        Font.MONO -> Typeface.createFromAsset(ctx.assets, if (weight >= 500) "fonts/plexmono-medium.ttf" else "fonts/plexmono-regular.ttf")
                    }
                }.getOrElse { Typeface.create(if (font == Font.MONO) Typeface.MONOSPACE else Typeface.SANS_SERIF, if (weight >= 600) Typeface.BOLD else Typeface.NORMAL) }
            }
        }
    }

    /** Degrau da escala: tamanho (sp), peso, tracking (em) e fonte. */
    enum class Type(val sp: Float, val weight: Int, val tracking: Float = 0f, val font: Font = Font.SANS, val caps: Boolean = false) {
        PAGE_TITLE(24f, 700, -0.03f, Font.DISPLAY),
        SECTION_TITLE(18f, 500, -0.02f, Font.DISPLAY),
        NUMBER(28f, 600, -0.02f, Font.MONO),
        CARD_TITLE(13f, 600),
        BODY(12f, 400),
        BODY_STRONG(12f, 500),
        CONTROL(12.5f, 500),
        LABEL(11f, 500),
        ID(11.5f, 400, 0f, Font.MONO),
        ID_STRONG(11.5f, 500, 0f, Font.MONO),
        CAPTION(11f, 400),
        HELP(10f, 400),
        TABLE_HEAD(10f, 600, 0.06f, Font.SANS, caps = true),
        SECTION_LABEL(10f, 600, 0.08f, Font.SANS, caps = true),
    }

    fun style(tv: TextView, type: Type, color: Int = INK) {
        tv.typeface = typeface(tv.context, type.font, type.weight)
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, type.sp)
        tv.letterSpacing = type.tracking
        tv.isAllCaps = type.caps
        tv.setTextColor(color)
        tv.includeFontPadding = false
        tv.setLineSpacing(0f, 1.3f)
    }

    // ---------------------------------------------------------------- formas

    fun dp(ctx: Context, v: Int) = (v * ctx.resources.displayMetrics.density).toInt()
    fun dpf(ctx: Context, v: Float) = v * ctx.resources.displayMetrics.density

    /** Retângulo com raio, preenchimento e borda de 1dp (cartões usam borda, nunca sombra). */
    fun box(ctx: Context, fill: Int, radiusDp: Int, stroke: Int? = null): GradientDrawable = GradientDrawable().apply {
        cornerRadius = dpf(ctx, radiusDp.toFloat())
        setColor(fill)
        if (stroke != null) setStroke(dp(ctx, 1).coerceAtLeast(1), stroke)
    }

    fun withAlpha(color: Int, alpha: Float): Int = Color.argb((alpha * 255).toInt().coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))
}
