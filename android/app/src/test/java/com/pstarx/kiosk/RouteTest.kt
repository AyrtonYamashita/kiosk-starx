package com.pstarx.kiosk

import com.pstarx.kiosk.device.Fix
import com.pstarx.kiosk.device.RouteFilter
import com.pstarx.kiosk.device.RouteSchedule
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class RouteTest {
    private val tz = "America/Sao_Paulo"
    private fun at(s: String): Long = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { timeZone = TimeZone.getTimeZone(tz) }.parse(s)!!.time

    @Test
    fun expedienteNoFusoDaOperacao() {
        val week = RouteSchedule(true, setOf(1, 2, 3, 4, 5), 8 * 60, 18 * 60, tz)
        assertTrue(week.contains(at("2026-12-21 08:00"))) // segunda
        assertFalse(week.contains(at("2026-12-21 07:59")))
        assertFalse(week.contains(at("2026-12-21 18:00")))
        assertFalse(week.contains(at("2026-12-20 10:00"))) // domingo
        assertFalse(week.copy(on = false).contains(at("2026-12-21 10:00")))
    }

    @Test
    fun expedienteQuePassaDaMeiaNoite() {
        val night = RouteSchedule(true, setOf(6), 22 * 60, 6 * 60, tz)
        assertTrue(night.contains(at("2026-12-26 23:00"))) // sábado
        assertTrue(night.contains(at("2026-12-27 03:00"))) // domingo cedo, da noite de sábado
        assertFalse(night.contains(at("2026-12-27 23:00")))
        assertFalse(night.contains(at("2026-12-26 03:00")))
    }

    @Test
    fun expedienteDoJsonDoPainel() {
        val s = RouteSchedule.fromJson(JSONObject("""{"on":true,"days":[1,5,9],"start":360,"end":1320,"tz":"$tz"}"""))!!
        assertEquals(setOf(1, 5), s.days)
        assertEquals(s, RouteSchedule.fromJson(s.toJson()))
        assertEquals(null, RouteSchedule.fromJson(null))
    }

    @Test
    fun pontosEmMovimentoEParado() {
        val f = RouteFilter()
        val t0 = 1_000_000L
        // ~0,0002° de latitude ≈ 22 m; 0,0003° ≈ 33 m
        assertTrue(f.accept(Fix(t0, -15.6, -56.1, 8f, null)))
        assertFalse("10 s depois: cedo demais", f.accept(Fix(t0 + 10_000, -15.6003, -56.1, 8f, null)))
        assertTrue("15 s e 33 m", f.accept(Fix(t0 + 15_000, -15.6003, -56.1, 8f, null)))
        assertFalse("parado: 1 min sem andar", f.accept(Fix(t0 + 75_000, -15.6003, -56.1, 8f, null)))
        assertTrue("parado: 5 min", f.accept(Fix(t0 + 15_000 + 300_000, -15.6003, -56.1, 8f, null)))
    }

    @Test
    fun descartaImprecisoESalto() {
        val f = RouteFilter()
        val t0 = 1_000_000L
        assertFalse("precisão de 300 m", f.accept(Fix(t0, -15.6, -56.1, 300f, null)))
        assertTrue(f.accept(Fix(t0, -15.6, -56.1, 10f, null)))
        assertFalse("120 m de precisão em movimento", f.accept(Fix(t0 + 30_000, -15.601, -56.1, 120f, null)))
        assertFalse("10 km em 30 s", f.accept(Fix(t0 + 30_000, -15.69, -56.1, 5f, null)))
        assertTrue("imprecisa entra como ponto de 5 min", f.accept(Fix(t0 + 300_000, -15.6005, -56.1, 120f, null)))
        assertFalse("relógio voltou", f.accept(Fix(t0 + 200_000, -15.61, -56.1, 5f, null)))
    }

    @Test
    fun distancia() {
        // 1° de latitude ≈ 111,2 km
        assertEquals(111_195.0, RouteFilter.distanceM(0.0, 0.0, 1.0, 0.0), 50.0)
    }
}
