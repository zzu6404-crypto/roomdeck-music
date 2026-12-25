#!/usr/bin/env python3
"""Compiles the shared app.css into CSS for old Tizen TV engines.

Samsung's 2017 TVs (Tizen 3.0, Chromium M47 – e.g. UE55M6399 on the T-KTS board) have no CSS
custom properties (var(--x)) and no flex gap. The shared stylesheet themes the UI with custom
properties on <body> (body.acc-blue, body.rad-round, body.gl-*, body.bg-pearl and the compound
body.bg-pearl.gl-medium / .gl-strong). This script:
  * resolves every var(--x) to a static value, with the defaults from body + body.tv (every TV
    page gets class "tv" from app.js) as the base,
  * repeats each themed declaration for every theme class set that changes a variable it uses
    (selectors get the classes on <body>: "body.acc-blue .x", "body.bg-pearl.gl-medium .x"),
  * drops the custom property declarations (harmless there, unused),
  * rounds odd font weights (650 -> 600, 750 -> 700) for Chromium 47,
  * adds margin fallbacks for the four flex rows that use gap, only where gap is missing
    (@supports not (gap: 1px)).

Usage: tv-css.py <in.css> <out.css>
"""
import re
import sys


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def split_top(text, sep):
    """Split on sep outside parentheses, brackets and quotes."""
    parts, buf, depth, quote = [], [], 0, ""
    i = 0
    while i < len(text):
        ch = text[i]
        if quote:
            buf.append(ch)
            if ch == "\\" and i + 1 < len(text):
                buf.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = ""
        elif ch in "\"'":
            quote = ch
            buf.append(ch)
        elif ch in "([":
            depth += 1
            buf.append(ch)
        elif ch in ")]":
            depth = max(0, depth - 1)
            buf.append(ch)
        elif ch == sep and depth == 0:
            parts.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
        i += 1
    parts.append("".join(buf))
    return parts


def parse_decls(inner):
    decls = []
    for raw in split_top(inner, ";"):
        raw = raw.strip()
        if not raw or ":" not in raw:
            continue
        prop, _, val = raw.partition(":")
        prop = prop.strip()
        val = " ".join(val.split())
        important = False
        m = re.search(r"\s*!important\s*$", val)
        if m:
            important = True
            val = val[:m.start()].strip()
        decls.append((prop, val, important))
    return decls


def parse_nodes(css):
    nodes, i, n = [], 0, len(css)
    while i < n:
        while i < n and css[i] in " \t\r\n":
            i += 1
        if i >= n:
            break
        j = i
        while j < n and css[j] not in "{;":
            j += 1
        if j >= n:
            break
        if css[j] == ";":
            prelude = css[i:j].strip()
            if prelude:
                nodes.append(("at", prelude, None))
            i = j + 1
            continue
        prelude = " ".join(css[i:j].split())
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == "{":
                depth += 1
            elif css[k] == "}":
                depth -= 1
            k += 1
        if depth:
            raise SystemExit("tv-css: unbalanced braces near: " + prelude[:60])
        inner = css[j + 1:k - 1]
        if prelude.startswith("@"):
            if prelude.startswith("@media") or prelude.startswith("@supports"):
                nodes.append(("block", prelude, parse_nodes(inner)))
            else:
                nodes.append(("raw", prelude, inner.strip()))
        else:
            nodes.append(("rule", prelude, parse_decls(inner)))
        i = k
    return nodes


def find_var(s, start):
    """s[start:] begins with 'var('. Return (name, fallback, end_index) with balanced parens."""
    depth, i = 0, start + 3
    while i < len(s):
        if s[i] == "(":
            depth += 1
        elif s[i] == ")":
            depth -= 1
            if depth == 0:
                inner = s[start + 4:i]
                parts = split_top(inner, ",")
                name = parts[0].strip()
                fallback = ",".join(parts[1:]).strip() if len(parts) > 1 else None
                return name, fallback, i + 1
        i += 1
    raise SystemExit("tv-css: unterminated var() in: " + s[:80])


def resolve(val, variables):
    out, i = [], 0
    while True:
        j = val.find("var(", i)
        if j < 0:
            out.append(val[i:])
            break
        out.append(val[i:j])
        name, fallback, end = find_var(val, j)
        if name in variables:
            out.append(resolve(variables[name], variables))
        elif fallback is not None:
            out.append(resolve(fallback, variables))
        else:
            raise SystemExit("tv-css: no value for " + name + " in: " + val[:90])
        i = end
    return "".join(out)


def used_vars(val):
    names, i = [], 0
    while True:
        j = val.find("var(", i)
        if j < 0:
            return names
        name, _fb, end = find_var(val, j)
        names.append(name)
        i = end


def fmt_decl(prop, val, important):
    return prop + ": " + val + (" !important" if important else "")


BODY_THEME = re.compile(r"^body((?:\.[a-z0-9-]+)+)$")


def add_body_classes(sel, classes):
    parts = []
    for one in split_top(sel, ","):
        one = one.strip()
        if not one:
            continue
        m = re.match(r"^body((?:\.[a-z0-9-]+)*)", one)
        if m and not re.match(r"^body[\w-]", one):
            # Classes already on <body> in this selector (e.g. body.bg-pearl .x) are not repeated:
            # repeating them would raise specificity and change which rule wins.
            have = set(c for c in m.group(1).split(".") if c)
            add = [c for c in classes if c not in have]
            affix = ("." + ".".join(add)) if add else ""
            parts.append("body" + m.group(1) + affix + one[m.end():])
        else:
            parts.append("body." + ".".join(classes) + " " + one)
    return ", ".join(parts)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    css = strip_comments(open(src, encoding="utf-8").read())
    nodes = parse_nodes(css)

    base, theme_rules = {}, []
    for kind, prelude, payload in nodes:
        if kind != "rule":
            continue
        props = [(p, v) for p, v, _imp in payload if p.startswith("--")]
        if not props:
            continue
        if prelude == "body":
            for p, v in props:
                base[p] = v
            continue
        for one in split_top(prelude, ","):
            one = one.strip()
            m = BODY_THEME.match(one)
            if not m:
                raise SystemExit("tv-css: custom properties outside body / body.<class>: " + prelude[:80])
            classes = tuple(sorted(c for c in m.group(1).split(".") if c))
            if classes == ("tv",):
                # Every TV page carries class "tv" (app.js), so its values belong to the base.
                for p, v in props:
                    base[p] = v
            else:
                theme_rules.append((classes, dict(props)))

    needed = set()
    for kind, _prelude, payload in nodes:
        if kind == "rule":
            for _p, v, _imp in payload:
                needed.update(used_vars(v))
        elif kind == "block":
            for k2, _p2, payload2 in payload:
                if k2 == "rule":
                    for _p, v, _imp in payload2:
                        needed.update(used_vars(v))

    themes, seen_cls = {}, []
    for classes, props in theme_rules:
        for c in classes:
            if c not in seen_cls:
                seen_cls.append(c)
        themes[classes] = {k: v for k, v in props.items() if k in needed}

    def apply_theme(classes):
        merged = dict(base)
        cset = set(classes)
        for rule_classes, props in theme_rules:
            if set(rule_classes) <= cset:
                merged.update(props)
        return merged

    # Candidate class sets: every single class and every compound rule's class set.
    candidates, seen_sets = [], set()
    for c in seen_cls:
        cs = (c,)
        if cs not in seen_sets:
            seen_sets.add(cs)
            candidates.append(cs)
    for classes, _props in theme_rules:
        if len(classes) > 1 and classes not in seen_sets:
            seen_sets.add(classes)
            candidates.append(classes)

    overrides = []
    seen = set()

    def add_override(ctx, sel, prop, val, important):
        key = (ctx, sel, prop, val, important)
        if key in seen:
            return
        seen.add(key)
        overrides.append((ctx, sel, prop, val, important))

    def body_classes_in(sel):
        found = set()
        for one in split_top(sel, ","):
            one = one.strip()
            m = re.match(r"^body((?:\.[a-z0-9-]+)*)", one)
            if m and not re.match(r"^body[\w-]", one):
                for c in m.group(1).split("."):
                    if c and c != "tv":
                        found.add(c)
        return frozenset(found)

    def emit_rule(sel, decls, ctx):
        out = []
        existing = body_classes_in(sel)
        base_sel = apply_theme(existing)
        for prop, val, important in decls:
            if prop.startswith("--"):
                continue
            if prop == "font-weight" and re.match(r"^\d+$", val):
                n = int(val)
                if 600 < n < 700:
                    val = "600"
                elif 700 < n < 800:
                    val = "700"
                elif 800 < n < 900:
                    val = "800"
            vars_here = used_vars(val)
            if vars_here:
                base_val = resolve(val, base_sel)
                for classes in candidates:
                    eff = tuple(sorted(set(existing) | set(classes)))
                    if eff == tuple(sorted(existing)):
                        continue
                    merged = apply_theme(eff)
                    try:
                        rv = resolve(val, merged)
                    except SystemExit:
                        continue
                    if rv != base_val:
                        add_override(ctx, add_body_classes(sel, classes), prop, rv, important)
                val = base_val
            out.append(fmt_decl(prop, val, important))
        return out

    def render_nodes(children, ctx):
        out = []
        for kind, prelude, payload in children:
            if kind == "rule":
                decls = emit_rule(prelude, payload, ctx)
                if decls:
                    out.append(prelude + " { " + "; ".join(decls) + "; }")
            elif kind == "raw":
                out.append(prelude + " { " + payload + " }")
            elif kind == "block":
                inner = render_nodes(payload, ctx + (prelude,))
                if inner:
                    out.append(prelude + " {\n" + "\n".join("  " + line for line in inner) + "\n}")
        return out

    top_out = render_nodes(nodes, ())

    # Theme overrides, grouped per context and selector, appended after the base rules so they
    # win over equally specific base declarations.
    grouped, order = {}, []
    for ctx, sel, prop, val, important in overrides:
        key = (ctx, sel)
        if key not in grouped:
            grouped[key] = []
            order.append(key)
        grouped[key].append(fmt_decl(prop, val, important))
    by_ctx = {}
    for ctx, sel in order:
        by_ctx.setdefault(ctx, []).append(sel + " { " + "; ".join(grouped[(ctx, sel)]) + "; }")

    extra = [
        "/* 1.4.1: Chromium M47 (Tizen 3.0) has no flex gap; margins only where gap is missing. */",
        "@supports not (gap: 1px) {",
        "  .pl-top-actions > * + * { margin-left: 2px; }",
        "  body.tv .pl-textbtn > * + * { margin-left: 10px; }",
        "  .suggest-item > * + * { margin-left: 10px; }",
        "  .handoff-btn > * + * { margin-left: 20px; }",
        "}",
    ]
    result = ["/* Generated by scripts/tv-css.py from www/css/app.css – do not edit. */"]
    result.extend(top_out)
    result.extend(extra)
    for ctx in sorted(by_ctx, key=lambda c: (len(c), c)):
        lines = by_ctx[ctx]
        text_ctx = "\n".join(lines)
        for at in reversed(ctx):
            text_ctx = at + " {\n" + "\n".join("  " + l for l in text_ctx.splitlines()) + "\n}"
        result.append(text_ctx)

    # The overrides above put a theme class on <body>, which adds specificity. A handful of
    # literal state rules (.pillbtn.accent, .segbtn.on, .chip.on, .tab.on, .cbtn.small, focused
    # backgrounds, .rows radius) relied on winning over variable-based rules of lower specificity.
    # These rules restore exactly that result (checked by scratch/css-parity.js).
    result.extend([
        "/* Literal state rules keep priority over the themed copies, as they do with CSS variables. */",
        "html body.tv .pillbtn.accent { border-color: transparent; }",
        "html body.tv .pillbtn.focused { background: rgba(255, 255, 255, .14); }",
        "html body.tv .mini.focused { background: rgba(255, 255, 255, .14); }",
        "html body.tv.rad-pill .rows.rows { border-radius: 40px; }",
        "body.tv:not(.bg-pearl) .segbtn.on { border-color: #fff; }",
        "body.tv:not(.bg-pearl) .chip.on { background: #fff; color: #0b0d17; border-color: #fff; }",
        "body.tv.bg-pearl .segbtn.on { background: #15141c; color: #fff; border-color: #15141c; }",
        "body.tv.bg-pearl .segbtn.focused { background: #fff; color: #0b0d17; }",
        "body.tv.bg-pearl .chip.on { background: #15141c; color: #fff; border-color: #15141c; }",
        "body.tv.bg-pearl .tab.on { color: #15141c; background: rgba(255, 255, 255, .72); }",
        "body.tv.bg-pearl .cbtn.small:not(.on) { color: #15141c; }",
        "body.tv.bg-pearl.gl-off .pillbtn.accent:not(.focused), body.tv.bg-pearl.gl-light .pillbtn.accent:not(.focused) { background: rgba(255, 255, 255, .48); }",
        "body.tv.bg-pearl.gl-medium .pillbtn.accent:not(.focused) { background: rgba(255, 255, 255, .56); }",
        "body.tv.bg-pearl.gl-strong .pillbtn.accent:not(.focused) { background: rgba(255, 255, 255, .7); }",
    ])

    text = "\n".join(result) + "\n"
    if "var(--" in text:
        line = next(l for l in text.splitlines() if "var(--" in l)
        raise SystemExit("tv-css: unresolved var() left: " + line[:120])
    if text.count("{") != text.count("}"):
        raise SystemExit("tv-css: unbalanced braces in output")
    open(dst, "w", encoding="utf-8", newline="\n").write(text)
    print("tv-css: %d theme sets (%s), %d override rules, %d bytes" % (
        len(themes), ", ".join("+".join(k) for k in themes), sum(len(v) for v in by_ctx.values()), len(text)))


if __name__ == "__main__":
    main()
