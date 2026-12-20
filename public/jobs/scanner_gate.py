"""Optional offline identity check for the private Daily_Office_Export.py.

No filesystem, network, logging or publishing. Give it one proposed association
and already verified PUBLIC location evidence. Never pass an applicant record.
Keep the private queue beside the private scanner. Only the return value of
admit() is eligible for projection into a fresh allowlisted candidate object.
The schema and online predecessor/identity validator must still pass.
"""
import hashlib
import json
import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Optional, Tuple

FIELDS = ("practice_name", "address", "city", "state", "zip", "phone", "website")
OFFICE_ID = re.compile(r"[a-zA-Z0-9-]{3,100}")
JOB_ID = re.compile(r"job-[a-f0-9]{24}")


def office_binding(row):
    values = [row.get(k) for k in FIELDS]
    if not all(v is None or isinstance(v, str) for v in values):
        raise ValueError("invalid_directory_row")
    raw = json.dumps(values, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def public_job_id(original_source_key):
    """Use the original *public* primary source key, never a private ID."""
    return "job-" + hashlib.sha256(original_source_key.encode("utf-8")).hexdigest()[:24]


def _text(v):
    if not isinstance(v, str):
        return ""
    return " ".join(unicodedata.normalize("NFC", v).casefold().split())


def _street(v):
    # Preserve unit numbers, floors, directions, punctuation within numbers
    # and all remaining tokens. Ambiguous variants go to private review.
    s = re.sub(r"(?<=\w)\.(?=\s|$)", "", _text(v)).replace(",", " ")
    s = re.sub(r"\s*#\s*", " ste ", s)
    s = re.sub(r"\b(?:suite|unit)\s+#?\s*", "ste ", s)
    return _text(s)


def _phone(v):
    n = re.sub(r"\D", "", _text(v))
    if len(n) == 11 and n.startswith("1"):
        n = n[1:]
    return n if len(n) == 10 else ""


def _near(first, second):
    try:
        if not all(type(n) in (int, float) and math.isfinite(n) for n in (*first, *second)):
            return False
        lat, lon = first
        y, x = second
        return (abs(lat) <= 90 and abs(lon) <= 180 and
                math.hypot((lat-y)*111320, (lon-x)*111320*math.cos(math.radians(y))) <= 250)
    except (ValueError, TypeError, OverflowError):
        return False


@dataclass(frozen=True, repr=False)
class LocationEvidence:
    # Values must come from the public job and corroborating public location
    # evidence, never copied from a guessed nearest directory candidate.
    office: str
    practice: str
    address: str
    city: str
    state: str
    zip: str
    visibility: str = "unknown"
    assignment: str = "unknown"
    source_verified: bool = False
    # Optional checks are vetoes, never a substitute for exact identity.
    office_phone: Optional[str] = None
    website: Optional[str] = None
    coordinates: Optional[Tuple[float, float]] = None


class OfficeGate:
    def __init__(self, visible, private_queue, *, verified_aliases=None):
        # Aliases must be separately documented by the employer at this
        # location. A group relationship by itself is never an alias.
        self._aliases = verified_aliases or {}
        self._queue = private_queue
        self._offices = {}
        for row in visible:
            key = row.get("location_id")
            if key:
                self._offices[key] = row if key not in self._offices else None

    def admit(self, private_ref, evidence, *, prior=None, reverified_primary=False):
        """Return a three-field public identity or None. Never export the queue.

        prior is the last accepted public identity for the same job, if any.
        Use reverified_primary only for v2 with fresh public employer proof.
        """
        def hold(reason):
            self._queue[private_ref] = reason
            return None

        e = evidence
        if e.visibility != "public":
            return hold("confidential_or_unclear")
        if e.assignment != "verified_single_office":
            return hold("multi_site_or_uncertain")
        if e.source_verified is not True:
            return hold("source_unverified")
        if not isinstance(e.office, str) or not OFFICE_ID.fullmatch(e.office):
            return hold("unmatched")
        if e.office not in self._offices:
            return hold("unmatched")
        row = self._offices[e.office]
        if row is None:
            return hold("duplicate_directory_id")
        profile = row.get("profile") or {}
        check = row.get("web_check")
        if (row.get("archive") or (row.get("proof") or {}).get("grade") != "direct" or
                any(n.get("kind") == "contact" for n in (profile.get("notes") or [])) or
                (check and check.get("effect") not in ("open_verified", "open_corrected"))):
            return hold("directory_review")
        if not all(_text(row.get(k)) for k in FIELDS[:5]):
            return hold("incomplete_address")
        if _street(e.address) != _street(row["address"]):
            return hold("address_or_suite")
        if any(_text(getattr(e, k)) != _text(row[k]) for k in ("city", "state", "zip")):
            return hold("location_conflict")
        names = (row["practice_name"], *self._aliases.get(e.office, ()))
        if not _text(e.practice) or _text(e.practice) not in {_text(n) for n in names}:
            return hold("practice_or_brand")
        if e.office_phone is not None:
            if not _phone(e.office_phone) or _phone(e.office_phone) != _phone(row.get("phone")):
                return hold("phone_conflict")
        if e.website is not None:
            # Deliberately require the same public practice URL. A job-board
            # URL is a source, not the practice's verified website.
            if not e.website or e.website.rstrip("/") != (row.get("website") or "").rstrip("/"):
                return hold("website_conflict")
        if e.coordinates is not None and not _near(e.coordinates, (row.get("latitude"), row.get("longitude"))):
            return hold("coordinate_conflict")
        digest = office_binding(row)
        if prior is not None:
            if prior.get("office") != e.office:
                return hold("job_moved_office")
            if prior.get("binding") != digest and reverified_primary is not True:
                return hold("contact_changed")
        self._queue.pop(private_ref, None)
        return {"office": e.office, "binding": digest, "identity": "verified_single_office"}
