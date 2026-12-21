import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("writes a header and CRLF-separated rows", () => {
    expect(toCsv(["a", "b"], [{ a: 1, b: true }])).toBe("a,b\r\n1,true\r\n");
  });

  it("quotes commas, quotes and newlines", () => {
    expect(toCsv(["x"], [{ x: 'He said "hi", then\nleft' }])).toBe('x\r\n"He said ""hi"", then\nleft"\r\n');
  });

  it("joins arrays and blanks nulls", () => {
    expect(toCsv(["a", "b"], [{ a: ["punjabi", "jain"], b: null }])).toBe("a,b\r\npunjabi; jain,\r\n");
  });

  it.each(["=HYPERLINK(1)", "+1", "-2", "@SUM(A1)"])("neutralises spreadsheet formula %s", (value) => {
    expect(toCsv(["x"], [{ x: value }]).split("\r\n")[1]).toBe(`'${value}`);
  });
});
