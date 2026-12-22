# Synthetic packet generator

From the repository root, run:

```bash
uv run --with reportlab --with pillow python tools/generate_packets.py
```

Python 3.12 or newer is required. The fixed random seed and ReportLab's `invariant=1` canvas option make regeneration deterministic as far as practical. Regeneration replaces `packets/` and rewrites `server/seed/cases.json`, `server/seed/history.json`, and `lab-materials/instructor-answer-key.md`.

The generator produces 150 production and 12 training cases (317 documents), with one-page PDF documents plus three scanned PNG documents per set. The original case IDs are stable; production cases 37–150 cycle through deterministic clean, denial, missing-information, manual-review, distractor, age-boundary, and date/rating-threshold scenarios across all seven categories. Every field is rendered as an independent bordered box (small label above the value, two columns where practical, and 14-point gaps) to improve parse/citation granularity. Documents use plain-language category and condition descriptions; machine enum values appear only in the JSON ground truth. The generator also writes per-document extraction ground truth, expected rules outcomes, the instructor answer key, and 240 historical dashboard decisions. Validate the answer key with:

```bash
npx vitest run server/seed
```

All applicants, issuers, tribes, counties, identifiers, facilities, documents, and history are synthetic and fictional. No SSNs or real records are used. Every generated document is labeled **SYNTHETIC DOCUMENT FOR TRAINING USE ONLY — NOT A REAL RECORD**.
