package com.pstarx.kiosk

import com.pstarx.kiosk.device.CellInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CellInfoTest {
    @Test
    fun `tipo da rede vira geração`() {
        assertEquals("2G", CellInfo.generation(2)) // EDGE
        assertEquals("3G", CellInfo.generation(15)) // HSPA+
        assertEquals("4G", CellInfo.generation(13)) // LTE
        assertEquals("4G", CellInfo.generation(19)) // LTE com agregação
        assertEquals("5G", CellInfo.generation(20)) // NR
        assertNull(CellInfo.generation(0))
        assertNull(CellInfo.generation(18)) // chamada por Wi-Fi: não é sinal de antena
    }
}
