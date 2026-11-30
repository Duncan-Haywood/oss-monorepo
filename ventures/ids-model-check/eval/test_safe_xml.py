import os
import tempfile
import unittest

import safe_xml

BOMB = b"""<?xml version="1.0"?>
<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]>
<ids>&lol2;</ids>"""
XXE = b"""<?xml version="1.0"?>
<!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>"""
OK = b"""<?xml version="1.0" encoding="UTF-8"?>
<ids xmlns="http://standards.buildingsmart.org/IDS"><info><title>t</title></info></ids>"""


class SafeXml(unittest.TestCase):
    def write(self, data):
        fd, path = tempfile.mkstemp(suffix=".ids")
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

    def test_parses_plain_file(self):
        root = safe_xml.load(self.write(OK)).getroot()
        self.assertEqual(root.tag, "{http://standards.buildingsmart.org/IDS}ids")
        self.assertEqual(root[0][0].text, "t")


if __name__ == "__main__":
    unittest.main()
