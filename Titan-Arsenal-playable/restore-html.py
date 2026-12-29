from pathlib import Path
import hashlib, io, zipfile

here = Path(__file__).resolve().parent
output = here / "Iron-Divide-Titan-Arsenal.html"
if output.exists():
    raise SystemExit("Output already exists; remove or rename it first.")
archive = b"".join((here / f"part-{i:02d}").read_bytes() for i in range(8))
assert hashlib.sha256(archive).hexdigest() == "9c7aea3ee6a3012f34ac8c488d510aaff1e260b27d2c6f8e099867da134a5eba", "Archive checksum mismatch"
with zipfile.ZipFile(io.BytesIO(archive)) as z:
    data = z.read(output.name)
assert hashlib.sha256(data).hexdigest() == "709faac311c82f574e313b5550e71150381537fe1477c4bfe2573a9824d50859", "HTML checksum mismatch"
output.write_bytes(data)
print(f"Restored {output.name} ({len(data)} bytes).")
