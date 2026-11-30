import os
import tempfile
import unittest

import xml_no_dtd


class XmlNoDtdTest(unittest.TestCase):
    def write(self, data):
        fd, path = tempfile.mkstemp(suffix=".xml")
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        self.addCleanup(os.remove, path)
        return path

    def test_plain_xml_parses_with_namespaces(self):
        tree = xml_no_dtd.parse(self.write(
            b'<?xml version="1.0"?><xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">'
            b'<xs:complexType name="IfcWall"/></xs:schema>'))
        ct = tree.getroot()[0]
        self.assertEqual(ct.tag, "{http://www.w3.org/2001/XMLSchema}complexType")
        self.assertEqual(ct.get("name"), "IfcWall")

    def test_external_entity_refused(self):
        path = self.write(b'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>')
        with self.assertRaises(xml_no_dtd.DoctypeRefused):
            xml_no_dtd.parse(path)

    def test_entity_expansion_refused(self):
        path = self.write(b'<!DOCTYPE r [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]><r>&b;</r>')
        with self.assertRaises(xml_no_dtd.DoctypeRefused):
            xml_no_dtd.parse(path)

    def test_large_file_read_in_chunks(self):
        body = b"<r>" + b"<e/>" * 50000 + b"</r>"
        self.assertEqual(len(xml_no_dtd.parse(self.write(body)).getroot()), 50000)


if __name__ == "__main__":
    unittest.main()
