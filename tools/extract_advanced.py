"""Extract text from the Advanced PDF for inspection.

Usage: py tools/extract_advanced.py
Writes tools/advanced_raw.txt and prints a sample so we can judge OCR quality
and locate the alphabetical index (authentic headwords).
"""
import sys
from pathlib import Path

try:
    from pypdf import PdfReader
except Exception as e:
    print("pypdf missing:", e)
    sys.exit(1)

root = Path(__file__).resolve().parent.parent
pdf = root / "English Vocabulary In Use (Advanced) (2nd Ed) (2002)_text.pdf"
reader = PdfReader(str(pdf))
n = len(reader.pages)
print("pages:", n)

parts = []
for i, page in enumerate(reader.pages):
    try:
        parts.append(f"\n===== PAGE {i+1} =====\n" + (page.extract_text() or ""))
    except Exception as ex:
        parts.append(f"\n===== PAGE {i+1} (error {ex}) =====\n")

text = "".join(parts)
out = root / "tools" / "advanced_raw.txt"
out.write_text(text, encoding="utf-8")
print("chars:", len(text))
print("wrote:", out)

# Print a sample from a middle page and near the end (index).
mid = n // 2
print("\n--- sample middle page", mid, "---")
print((reader.pages[mid].extract_text() or "")[:1200])
