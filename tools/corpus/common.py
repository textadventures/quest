import hashlib
import re

_STRIP = re.compile(r"[\s{}]+")

# Only these are compared with Core. The package saver rewrites types,
# templates and verbs (resolves [Template] references, expands string lists,
# drops attributes), so those are always counted as library code.
COMPARED = ("function", "command")


def script_key(el):
    if el.tag == "function":
        key = (el.get("parameters") or "").replace(" ", "") + "|" + \
            (el.get("type") or "") + "|" + "".join(el.itertext())
    else:
        s = el.find("script")
        key = "".join(s.itertext()) if s is not None else (el.text or "")
    # String contents are blanked: the saver resolves [Template] references
    # inside them, so an override that changes only message text is missed.
    key = re.sub(r'"[^"\n]*"', '""', key)
    # Comments are dropped: the saver moves them around.
    key = re.sub(r"//[^\n]*", "", key)
    return _STRIP.sub("", key)


def script_hash(el):
    """Hash of a function's parameters and body, or a command's script,
    ignoring whitespace, braces, comments and string contents (see
    script_key): the saver reformats scripts."""
    return hashlib.sha1(script_key(el).encode()).hexdigest()[:16]


def element_hash(el):
    """Exact-ish hash for templates (used to identify the language)."""
    key = el.tag + repr(sorted((k, v) for k, v in el.attrib.items()
                               if k != "templatetype")) + "".join(el.itertext())
    return hashlib.sha1(re.sub(r"\s+", "", key).encode()).hexdigest()[:16]
