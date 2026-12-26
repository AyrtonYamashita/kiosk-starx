import { describe, expect, it } from "vitest";
import { severityOf, severitySql } from "../src/scanSeverity.js";

describe("gravidade dos erros de bipagem", () => {
  it("classifica pela mensagem normalizada do SSW", () => {
    expect(severityOf("este volume e do ctrc cgb#-#, em carregamento na placa p#x por usuario#.")).toBe(4);
    expect(severityOf("ctrc # nao pertence a este manifesto")).toBe(4);
    expect(severityOf("ctrc nao se encontra na sua unidade.")).toBe(3);
    expect(severityOf("unidade destino do ctrc nao esta nos filtros. unidades: plc.")).toBe(3);
    expect(severityOf("codigo nao pertence / nao localizado na empresa")).toBe(2);
    expect(severityOf("volume ja lido")).toBe(1);
    expect(severityOf("ctrc # ja foi lido nesta descarga")).toBe(1);
    expect(severityOf("mensagem nova do ssw")).toBe(2);
    expect(severityOf(null)).toBe(2);
  });
  it("o SQL traz as mesmas regras", () => {
    const sql = severitySql("s.error_key");
    expect(sql).toContain("WHEN s.error_key LIKE 'este volume e do ctrc%' THEN 4");
    expect(sql).toMatch(/ELSE 2 END\)$/);
  });
});
