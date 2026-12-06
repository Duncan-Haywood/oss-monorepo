import os
import tempfile
import unittest

import safe_xml

NS = "{http://schemas.microsoft.com/project}"
BOMB = b"""<?xml version="1.0"?>
<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]>
<Project xmlns="http://schemas.microsoft.com/project">&lol2;</Project>"""
XXE = b"""<?xml version="1.0"?>
<!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><Project>&x;</Project>"""
OK = b"""<?xml version="1.0" encoding="UTF-8"?>
<Project xmlns="http://schemas.microsoft.com/project"><Assignments><Assignment>
<UID>7</UID><WorkContour>6</WorkContour>
<TimephasedData><Type>1</Type><Value>PT8H30M0S</Value></TimephasedData>
</Assignment></Assignments></Project>"""


class SafeXml(unittest.TestCase):
    def write(self, data):
        fd, path = tempfile.mkstemp(suffix=".xml")
        os.write(fd, data)
        os.close(fd)
        self.addCleanup(os.remove, path)
        return path

    def test_refuses_entity_expansion(self):
        with self.assertRaises(safe_xml.ForbiddenDTD):
            safe_xml.load(self.write(BOMB))

    def test_refuses_external_entity(self):
        with self.assertRaises(safe_xml.ForbiddenDTD):
            safe_xml.load(self.write(XXE))

    def test_refuses_utf16_doctype(self):
        data = BOMB.replace(b'version="1.0"', b'version="1.0" encoding="UTF-16"').decode().encode("utf-16")
        with self.assertRaises(safe_xml.ForbiddenDTD):
            safe_xml.load(self.write(data))

    def test_reads_project_xml_assignment(self):
        root = safe_xml.load(self.write(OK)).getroot()
        a = next(root.iter(NS + "Assignment"))
        self.assertEqual(a.findtext(NS + "UID"), "7")
        self.assertEqual(a.findtext(NS + "WorkContour"), "6")
        self.assertEqual(a.find(NS + "TimephasedData").findtext(NS + "Value"), "PT8H30M0S")


if __name__ == "__main__":
    unittest.main()
