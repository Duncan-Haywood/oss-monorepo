"""ElementTree parsing that refuses a DOCTYPE, for the scripts that read
XML fetched from elsewhere (buildingSMART's XSDs, the IDS corpus).

A DOCTYPE is where entity declarations live: an external entity can read a
local file into the tree (XXE) and nested internal ones can expand to
gigabytes ("billion laughs"). Neither an XSD nor an IDS file needs one, so
the parse stops at the declaration, before any entity is defined. defusedxml
does the same; this keeps the scripts on the standard library.
"""
import xml.etree.ElementTree as ET


class DoctypeRefused(ValueError):
    pass


class _NoDoctype(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise DoctypeRefused(f"DOCTYPE {name!r} refused: entity declarations are not read")


def parse(path):
    """ET.parse(path), refusing any DOCTYPE."""
    parser = ET.XMLParser(target=_NoDoctype())
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            parser.feed(chunk)
    return ET.ElementTree(parser.close())
