import { describe, expect, it } from "vitest";
import {
  DEFAULT_INDENT,
  type Indent,
  indent,
  indentUnit,
  newline,
  outdent,
} from "./code-editor";

const dois: Indent = DEFAULT_INDENT;
const tab: Indent = { kind: "tab", size: 4 };

describe("indentUnit", () => {
  it("usa espaços ou tab conforme a configuração", () => {
    expect(indentUnit(dois)).toBe("  ");
    expect(indentUnit({ kind: "spaces", size: 4 })).toBe("    ");
    expect(indentUnit(tab)).toBe("\t");
  });
});

describe("indent (Tab)", () => {
  it("sem seleção, completa até a próxima coluna múltipla", () => {
    expect(indent("abc", 3, 3, dois)).toEqual({
      value: "abc ",
      start: 4,
      end: 4,
    });
    expect(indent("", 0, 0, dois)).toEqual({ value: "  ", start: 2, end: 2 });
  });

  it("insere um tab de verdade quando configurado", () => {
    expect(indent("a", 1, 1, tab)).toEqual({ value: "a\t", start: 2, end: 2 });
  });

  it("indenta todas as linhas de uma seleção de várias linhas", () => {
    const r = indent("a\nb\nc", 0, 5, dois);
    expect(r.value).toBe("  a\n  b\n  c");
    expect(r.start).toBe(2);
    expect(r.end).toBe(11);
  });

  it("não inclui a última linha quando a seleção termina no começo dela", () => {
    expect(indent("a\nb\n", 0, 4, dois).value).toBe("  a\n  b\n");
  });
});

describe("outdent (Shift+Tab)", () => {
  it("remove um nível das linhas da seleção", () => {
    const r = outdent("    a\n    b", 0, 11, dois);
    expect(r.value).toBe("  a\n  b");
  });

  it("remove só o que existe e aceita tab", () => {
    expect(outdent(" a", 2, 2, dois).value).toBe("a");
    expect(outdent("\ta", 2, 2, tab).value).toBe("a");
    expect(outdent("a", 1, 1, dois).value).toBe("a");
  });

  it("move o cursor junto com o texto", () => {
    const r = outdent("  abc", 5, 5, dois);
    expect(r).toEqual({ value: "abc", start: 3, end: 3 });
  });
});

describe("newline (Enter)", () => {
  it("mantém a indentação da linha atual", () => {
    expect(newline("  abc", 5, 5, dois)).toEqual({
      value: "  abc\n  ",
      start: 8,
      end: 8,
    });
  });

  it("aumenta um nível depois de abrir chave", () => {
    const r = newline("if (x) {", 8, 8, dois);
    expect(r.value).toBe("if (x) {\n  ");
  });

  it("coloca o fechamento em linha própria entre {}", () => {
    const r = newline("  f() {}", 7, 7, dois);
    expect(r.value).toBe("  f() {\n    \n  }");
    expect(r.start).toBe(7 + 1 + 4);
  });

  it("substitui a seleção", () => {
    expect(newline("ab", 0, 2, dois).value).toBe("\n");
  });
});
