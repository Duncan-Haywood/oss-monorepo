"""Parse XML files from outside the repository without DTDs or entities.

The eval and schema scripts read IDS files and buildingSMART XSDs fetched
from public repositories. Python's ElementTree expands internal entities
(a "billion laughs" file can exhaust memory), so every file is first run
through an expat pass that stops at a DOCTYPE or entity declaration before
anything is expanded. IDS and XSD files never need one. Standard library
only, so the scripts keep running with a bare python3.
"""
import xml.etree.ElementTree as ET
from xml.parsers import expat


class ForbiddenDTD(ValueError):
    pass


def _refuse(*_args):
    raise ForbiddenDTD("DTD or entity declaration refused")


def check(data: bytes) -> None:
    """Raise ForbiddenDTD if data declares a DOCTYPE or an entity."""
    p = expat.ParserCreate()
    p.StartDoctypeDeclHandler = _refuse
    p.EntityDeclHandler = _refuse
    p.UnparsedEntityDeclHandler = _refuse
    p.ExternalEntityRefHandler = _refuse
    p.Parse(data, True)


def load(path) -> ET.ElementTree:
    """Read path and return its tree, refusing DTDs and entities."""
    with open(path, "rb") as f:
        data = f.read()
    check(data)
    return ET.ElementTree(ET.fromstring(data))
