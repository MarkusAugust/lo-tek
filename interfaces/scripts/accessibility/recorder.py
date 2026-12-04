"""What AT-SPI gives a screen reader, recorded the way Orca reads it.

Started by `check-accessibility-tree.ts`. Prints one JSON object per line:

  {"kind": "ready"}
  {"kind": "event", "type": ..., "detail1": ..., "text": ..., "node": {...},
   "ancestors": [...]}

`node` and each ancestor are {role, name, description, states, attributes},
and an answer's node also has its `text`.
`text` is what was inserted, for `object:text-changed:insert`. `ancestors` is
the chain from the parent up to the document, given for focus events and
text insertions, since that is where a screen reader looks to say which
dialog the focus entered and which live region the text is in.

Documented: the events and object attributes are those Core-AAM 1.2 maps for
ATK/AT-SPI2, https://w3c.github.io/core-aam/ (state changes, `text_changed`,
`object:property-change:accessible-name`, `live`/`container-live`).
"""

import json
import sys

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib  # noqa: E402

# The object attributes a contract reads. The rest are left out of the record.
# The properties' attributes come from the conductor, after "--attributes".
ATTRIBUTES = ["id", "tag", "live", "container-live", "atomic", "container-atomic", "relevant"]


def describe(acc, with_text=False):
    if acc is None:
        return None
    try:
        role = acc.get_role_name()
        name = acc.get_name() or ""
        description = acc.get_description() or ""
    except GLib.Error:
        return None
    try:
        raw = acc.get_attributes() or {}
    except GLib.Error:
        raw = {}
    # A state set that cannot be read is said so: read as empty, a state
    # that must be missing, as "not enabled" for disabled, would pass.
    unreadable = None
    try:
        states = sorted(Atspi.StateType(s).value_nick for s in acc.get_state_set().get_states())
    except GLib.Error as error:
        states = []
        unreadable = f"the state set: {error}"
    described = {
        "role": role,
        "name": name,
        "description": description,
        "states": states,
        "attributes": {k: raw[k] for k in ATTRIBUTES if k in raw},
    }
    if unreadable is not None:
        described["unreadable"] = unreadable
    if with_text:
        described["text"] = flatten(acc)
    return described


def ancestors(acc):
    chain = []
    current = acc
    for _ in range(60):
        try:
            current = current.get_parent()
        except GLib.Error:
            break
        if current is None:
            break
        described = describe(current)
        if described is None:
            break
        chain.append(described)
        if described["role"] in ("document web", "frame", "application"):
            break
    return chain


def emit(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


WITH_ANCESTORS = (
    "object:state-changed:focused",
    "object:text-changed:insert",
    "object:children-changed:add",
)

EMBEDDED = "￼"


def flatten(acc, depth=0):
    """The text of a node with its embedded objects read out, as Orca does:
    in AT-SPI a child element sits in its parent's text as U+FFFC, and the
    hypertext interface says which child each one is."""
    if acc is None or depth > 20:
        return ""
    try:
        text_iface = acc.get_text_iface()
    except GLib.Error:
        text_iface = None
    if text_iface is None:
        # A node that is gone by the time it is read, as a closed toast is.
        try:
            return acc.get_name() or ""
        except GLib.Error:
            return ""
    try:
        text = Atspi.Text.get_text(acc, 0, Atspi.Text.get_character_count(acc))
    except GLib.Error:
        return ""
    return expand(acc, text, 0, depth)


def expand(acc, text, offset, depth):
    if EMBEDDED not in text:
        return text
    out = []
    for i, char in enumerate(text):
        if char != EMBEDDED:
            out.append(char)
            continue
        try:
            index = Atspi.Hypertext.get_link_index(acc, offset + i)
            link = Atspi.Hypertext.get_link(acc, index) if index >= 0 else None
            child = Atspi.Hyperlink.get_object(link, 0) if link is not None else None
        except GLib.Error:
            child = None
        out.append(flatten(child, depth + 1))
    return "".join(out)


focused = {"acc": None}
# The documents by title, from document:load-complete.
documents = {}


def on_event(event):
    if event.type.startswith("document:load-complete"):
        try:
            documents[event.source.get_name() or ""] = event.source
        except GLib.Error:
            pass
    if event.type.startswith("object:state-changed:focused") and event.detail1 == 1:
        focused["acc"] = event.source
    text = None
    embedding = False
    if event.type.startswith("object:text-changed"):
        try:
            text = event.any_data if isinstance(event.any_data, str) else str(event.any_data)
        except Exception:  # noqa: BLE001
            text = None
        # Firefox inserts a new element as an embedded object; the text a
        # screen reader speaks is the child's.
        if text and EMBEDDED in text:
            # Only embedded objects: a child element was inserted, and its own
            # text may arrive as an event of its own as well.
            embedding = text.strip(EMBEDDED) == ""
            text = expand(event.source, text, event.detail1, 0)
    elif event.type.startswith("object:children-changed:add"):
        # A child that arrives with its text already in it comes as a new
        # child, not as inserted text. In a live region a screen reader speaks
        # the child's text, so it is read out the same way.
        embedding = True
        child = event.any_data if isinstance(event.any_data, Atspi.Accessible) else None
        text = flatten(child) if child is not None else None
    emit({
        "kind": "event",
        "type": event.type,
        "detail1": event.detail1,
        "text": text,
        "embedding": embedding,
        "node": describe(event.source),
        "ancestors": ancestors(event.source) if event.type.startswith(WITH_ANCESTORS) else [],
    })


def on_stdin(source, condition):
    """"forget": a new page, so no node has focus yet.

    "focused <tag>": the node that last got focus, as it is now: name,
    description and states read again, since a field can turn invalid while
    the focus stays on it. Answered after every event before the command.

    "node <tag> <title> <id>": the node of the element with the id, as a
    screen reader reading the page finds it, and the document's text."""
    line = sys.stdin.readline()
    if not line:
        Atspi.event_quit()
        return False
    parts = line.strip().split(" ", 1)
    if parts[0] == "forget":
        focused["acc"] = None
    elif parts[0] == "focused":
        acc = focused["acc"]
        # AT-SPI keeps a cache on this side, updated by the browser's events.
        # A browser that changes a description without sending the event
        # leaves the old value there, so the answer is read past it, from the
        # browser. Whether the event came is checked separately.
        if acc is not None:
            try:
                acc.clear_cache()
            except GLib.Error:
                pass
        emit({
            "kind": "focused",
            "tag": parts[1] if len(parts) > 1 else "",
            "node": describe(acc, with_text=True),
            "ancestors": ancestors(acc) if acc is not None else [],
        })
    elif parts[0] == "node":
        # "node <tag> <title> <id>": the node whose id attribute is <id> in
        # the document titled <title>, and that document's text.
        tag, title, wanted = (parts[1].split(" ", 2) + ["", "", ""])[:3]
        document = find_document(title)
        found = None
        text = ""
        unreadable = []
        if document is not None:
            # A node the browser would not answer for may be the one, so the
            # tree is read again. Once a table was not found in Firefox, and
            # the next question found its cells.
            for _ in range(3):
                try:
                    document.clear_cache()
                except GLib.Error:
                    pass
                unreadable = []
                found = find_id(document, wanted, unreadable)
                if found is not None or not unreadable:
                    break
            text = flatten(document)
        emit({
            "kind": "node",
            "tag": tag,
            "node": describe(found, with_text=True) if found is not None else None,
            "document": text,
            "missing": missing(document, unreadable) if found is None else None,
        })
    return True


def children(acc):
    try:
        count = acc.get_child_count()
    except GLib.Error:
        return []
    out = []
    for i in range(count):
        try:
            child = acc.get_child_at_index(i)
        except GLib.Error:
            child = None
        if child is not None:
            out.append(child)
    return out


def find_document(title):
    """The document with the title: the one whose tree the browser last said
    was complete. Searching from the desktop went through the whole browser
    window, and found nothing once it had grown over a run."""
    return documents.get(title)


def find_id(acc, wanted, unreadable, depth=0):
    """The node with the id. A node the browser would not answer for is added
    to `unreadable`: it may be the one, so "not found" is not the answer."""
    if depth > 60:
        return None
    for child in children(acc):
        try:
            attributes = child.get_attributes() or {}
        except GLib.Error as error:
            unreadable.append(str(error))
            attributes = {}
        if attributes.get("id") == wanted:
            return child
        hit = find_id(child, wanted, unreadable, depth + 1)
        if hit is not None:
            return hit
    return None


def missing(document, unreadable):
    """What the browser gave instead of the node, for the message."""
    if document is None:
        return "the document is not known"
    return "\n".join([*(f"would not answer: {error}" for error in unreadable), *outline(document)])


def outline(acc, depth=0):
    if depth > 8:
        return []
    try:
        id = (acc.get_attributes() or {}).get("id", "")
        line = f"{acc.get_role_name()} #{id} {acc.get_name()!r}"
    except GLib.Error as error:
        line = f"would not answer: {error}"
    return ["  " * depth + line] + [line for child in children(acc) for line in outline(child, depth + 1)]


Atspi.init()
listener = Atspi.EventListener.new(on_event)
# The AT-SPI states the contracts can name come from the conductor, which
# reads them from ATSPI_STATES in platform.ts.
ARGS = sys.argv[1:]
SPLIT = ARGS.index("--attributes") if "--attributes" in ARGS else len(ARGS)
STATES = ARGS[:SPLIT]
ATTRIBUTES.extend(ARGS[SPLIT + 1:])
if not STATES:
    sys.exit("recorder.py: no states given")
for event_type in (
    *(f"object:state-changed:{state}" for state in STATES),
    "object:text-changed:insert",
    "object:children-changed:add",
    "object:property-change:accessible-name",
    "object:property-change:accessible-description",
    # The document's tree is complete: before this, the browser folds changes
    # into the tree it is building, and a live region is not a region yet.
    "document:load-complete",
):
    listener.register(event_type)
GLib.io_add_watch(sys.stdin, GLib.IO_IN | GLib.IO_HUP, on_stdin)
emit({"kind": "ready"})
Atspi.event_main()
