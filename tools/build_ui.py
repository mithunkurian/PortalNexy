"""Create an explicit public-only Firebase bundle; never copy backend or local secrets."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ('index.html', 'portal-shell.css', 'portal-shell.js', 'portal-auth.js', 'nexy-journal.js', 'atlas-progress.js', 'development-tracker.js', 'communication-room.js', 'agent-monitor.js', 'ledger.js', 'nexy-health.js', 'nexy-health.css', 'atlas-live.js', 'atlas-test-journal.js', 'ibkr-status.js')

def main():
    destination = ROOT/'public'
    destination.mkdir(exist_ok=True)
    # Refuse unexpected files rather than silently publishing or deleting them.
    unexpected = {p.name for p in destination.iterdir()}-set(ASSETS)
    if unexpected:
        raise SystemExit('Unexpected files in public/; inspect them before building: '+', '.join(sorted(unexpected)))
    for asset in ASSETS:
        shutil.copyfile(ROOT/asset, destination/asset)
    print(f'Built {len(ASSETS)} public assets. Backend, credentials and historical content excluded.')

if __name__ == '__main__':
    main()
