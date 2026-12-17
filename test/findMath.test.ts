import { calloutAround, findAllMath, findMathAt, findMathInQuote, needsRawFallback } from "../src/latex/findMath";

const doc = "Energy $E=mc^2$ costs \\$5 and $ 6, `$x$` ok.\n$$\n\\frac{a}{b}\n$$\nend";

test("inline", () => {
  const p = doc.indexOf("mc");
  expect(findMathAt(doc, p)).toEqual({ from: 7, to: 15, inner: "E=mc^2", display: false });
});
test("on delimiter counts", () => {
  expect(findMathAt(doc, 7)?.inner).toBe("E=mc^2");
});
test("escaped dollar is not math", () => {
  expect(findMathAt(doc, doc.indexOf("\\$5") + 2)).toBeNull();
});
test('"$ 6" with space is not math', () => {
  expect(findMathAt(doc, doc.indexOf("$ 6") + 2)).toBeNull();
});
test("inline code is not math", () => {
  expect(findMathAt(doc, doc.indexOf("$x$") + 1)).toBeNull();
});
test("display block across lines", () => {
  const r = findMathAt(doc, doc.indexOf("frac"))!;
  expect(r.display).toBe(true);
  expect(r.inner).toBe("\n\\frac{a}{b}\n");
  expect(doc.slice(r.from, r.to)).toBe("$$\n\\frac{a}{b}\n$$");
});
test("plain text", () => {
  expect(findMathAt(doc, doc.length - 1)).toBeNull();
});
test("fenced code block is not math", () => {
  const d = "```\n$a$\n```\n";
  expect(findMathAt(d, d.indexOf("a"))).toBeNull();
});

const ok = () => [];
const r = (inner: string, display = false) => ({ from: 0, to: 0, inner, display });
test.each(["\\begin{aligned}a&=b\\end{aligned}", "x \\label{eq}", "x \\tag{A}", "a\\\\\nb"])(
  "fallback for %s", (s) => expect(needsRawFallback(r(s, true), ok)).toBe(true));
test("numbered equation is not a fallback, and its tag isn't validated", () => {
  const seen: string[] = [];
  expect(needsRawFallback(r("\nx \\tag{1}\n", true), (s) => { seen.push(s); return []; })).toBe(false);
  expect(seen).toEqual(["x"]);
});
test("findAllMath lists formulas in order", () => {
  expect(findAllMath("$a$ and $$b$$").map((m) => m.inner)).toEqual(["a", "b"]);
});
test("fallback when validator reports errors", () => {
  expect(needsRawFallback(r("\\mymacro x"), () => [{ code: "unknown-command" }])).toBe(true);
});
test("a formula wrapped onto several source lines (a line break is a space in LaTeX) is edited", () => {
  const inner = "\nM^{*}(s)=argmin_{m\\geq0} <[D_{func}(G,G'|s)-\\Delta g^{T} \\cdot M \\cdot \\Delta g]^{2}>_{G,G'}\n" +
    "+\\alpha ||M||_{2} \\tag{1}\n";
  expect(needsRawFallback(r(inner, true), ok)).toBe(false);
});
test("a matrix written over several lines is edited", () => {
  expect(needsRawFallback(r("\n\\begin{pmatrix}a & b\\\\\nc & d\\end{pmatrix}\n", true), ok)).toBe(false);
});
test("\\\\ outside a matrix (a multi-line formula) stays raw text", () => {
  expect(needsRawFallback(r("\\begin{pmatrix}a\\\\b\\end{pmatrix} = c \\\\ d", true), ok)).toBe(true);
});
test("display block with surrounding newlines is fine", () => {
  expect(needsRawFallback(r("\n\\frac{a}{b}\n", true), ok)).toBe(false);
});

test("single-line matrix is edited in the math editor", () => {
  const r = { from: 0, to: 0, display: true, inner: String.raw`\begin{pmatrix}a & b\\ c & d\end{pmatrix}` };
  expect(needsRawFallback(r, () => [])).toBe(false);
});
test("other environments stay raw text", () => {
  const r = { from: 0, to: 0, display: true, inner: String.raw`\begin{aligned}a &= b\end{aligned}` };
  expect(needsRawFallback(r, () => [])).toBe(true);
});

describe("math in a callout or quote", () => {
  const callout = "> [!claude]\n> Text $x^2$ here\n>\n> $$\n> E = mc^2\n> $$\n> after\n";
  test("display math leaves out the line's > markers", () => {
    const m = findMathAt(callout, callout.indexOf("mc"))!;
    expect(m.display).toBe(true);
    expect(m.inner.trim()).toBe("E = mc^2");
    expect(callout.slice(m.from, m.to)).toBe("$$\n> E = mc^2\n> $$");
  });
  test("nested quotes", () => {
    const d = "> > $$\n> > a \\tag{1}\n> > $$\n";
    expect(findMathAt(d, d.indexOf("a"))!.inner.trim()).toBe("a \\tag{1}");
  });
  test("inline math in a callout", () => {
    expect(findMathAt(callout, callout.indexOf("x^2"))!.inner).toBe("x^2");
  });
  test("a > at a line start outside a quote stays part of the formula", () => {
    const d = "$$\na\n> b\n$$";
    expect(findMathAt(d, d.indexOf("a"))!.inner).toBe("\na\n> b\n");
  });
});

describe("findMathInQuote (a click in a rendered callout)", () => {
  const d = "$a$\n\n> [!claude]\n> Text $x^2$ and `$c$`\n> $$\n> E = mc^2\n> $$\n\n$b$\n> other $q$\n";
  const start = d.indexOf("> [!claude]");
  test("the n-th formula of the callout", () => {
    expect(findMathInQuote(d, start, 0)!.inner).toBe("x^2");
    expect(findMathInQuote(d, start, 1)!.inner.trim()).toBe("E = mc^2");
  });
  test("nothing past the callout's end", () => {
    expect(findMathInQuote(d, start, 2)).toBeNull();
  });
  test("a position inside the callout's first line works too", () => {
    expect(findMathInQuote(d, start + 4, 0)!.inner).toBe("x^2");
  });
});

describe("calloutAround (the lines Live Preview draws as one callout block)", () => {
  const d = "top\n> [!claude]\n> Text $x$\n> $$\n> a\n> $$\nafter\n> plain quote $y$\n";
  test("from the header line's start to the last > line's end", () => {
    const c = calloutAround(d, d.indexOf("$x$"))!;
    expect(d.slice(c.from, c.to)).toBe("> [!claude]\n> Text $x$\n> $$\n> a\n> $$");
  });
  test("a plain quote is not a callout", () => {
    expect(calloutAround(d, d.indexOf("$y$"))).toBeNull();
  });
  test("outside any quote", () => {
    expect(calloutAround(d, 1)).toBeNull();
  });
});
