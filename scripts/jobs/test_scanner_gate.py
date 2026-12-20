"""Only fictional public examples. No downloaded private state."""
import json
import sys
import unittest
from dataclasses import replace
from pathlib import Path

JOBS = Path(__file__).resolve().parents[2] / "public" / "jobs"
sys.path.insert(0, str(JOBS))
from scanner_gate import LocationEvidence, OfficeGate, office_binding, public_job_id


def example(name):
    return json.loads((JOBS / "examples" / (name + ".json")).read_text())


class GateTest(unittest.TestCase):
    def setUp(self):
        self.queue = {}
        self.rows = example("directory")["visible"]
        self.gate = OfficeGate(self.rows, self.queue)
        self.evidence = LocationEvidence(
            "office-example-a", "Fictional Example Dental", "123 Example Ave. Suite 301",
            "Example", "IL", "00000", "public", "verified_single_office", True,
            website="https://clinic.example.org",
        )

    def test_exact_ids_and_binding_match_node(self):
        ad = example("snapshot.v2")["jobs"][0]
        self.assertEqual(public_job_id(ad["sources"][0]["key"]), ad["id"])
        self.assertEqual(office_binding(self.rows[0]), ad["binding"])
        self.assertEqual(self.gate.admit("opaque-local-ref", self.evidence),
                         {k: ad[k] for k in ("office", "binding", "identity")})
        self.assertEqual(self.queue, {})

    def test_conflicts_and_unmatched_preserved_for_private_review(self):
        cases = [
            ({"visibility": "confidential"}, "confidential_or_unclear"),
            ({"assignment": "two_offices"}, "multi_site_or_uncertain"),
            ({"source_verified": False}, "source_unverified"),
            ({"office": "no-such-office"}, "unmatched"),
            ({"office": "office-example-b"}, "address_or_suite"),
            ({"address": "123 Example Ave"}, "address_or_suite"),
            ({"address": "123 Example Ave Ste 302"}, "address_or_suite"),
            ({"city": "Second"}, "location_conflict"),
            ({"practice": "Fictional Neighbor Dental"}, "practice_or_brand"),
            ({"office_phone": "312-555-0130"}, "phone_conflict"),
            ({"website": "https://other.example.org"}, "website_conflict"),
            ({"coordinates": (20.0, -100.0)}, "coordinate_conflict"),
        ]
        for i, (change, code) in enumerate(cases):
            self.assertIsNone(self.gate.admit(i, replace(self.evidence, **change)))
            self.assertEqual(self.queue[i], code)
        self.assertEqual(len(self.queue), len(cases))
        self.assertIsNotNone(self.gate.admit(1, self.evidence))
        self.assertNotIn(1, self.queue)
        self.assertEqual(len(self.queue), len(cases)-1)

    def test_duplicates_aliases_and_contact_corrections(self):
        duplicate = OfficeGate(self.rows + [self.rows[0]], self.queue)
        self.assertIsNone(duplicate.admit("x", self.evidence))
        self.assertEqual(self.queue["x"], "duplicate_directory_id")
        e = replace(self.evidence, practice="Example Local Brand")
        gate = OfficeGate(self.rows, self.queue, verified_aliases={e.office: [e.practice]})
        prior = gate.admit("x", e)
        self.assertIsNotNone(prior)
        self.rows[0]["address"] = "123 Example Ave #303"
        e = replace(e, address="123 Example Ave Suite 303")
        self.assertIsNone(gate.admit("x", e, prior=prior))
        self.assertEqual(self.queue["x"], "contact_changed")
        self.assertNotEqual(gate.admit("x", e, prior=prior, reverified_primary=True)["binding"], prior["binding"])
        self.rows[0]["profile"] = {"notes": [{"kind": "contact"}]}
        self.assertIsNone(gate.admit("x", e))
        self.assertEqual(self.queue["x"], "directory_review")


if __name__ == "__main__":
    unittest.main()
