"""Builds the monster models into apps/client/src/models/rigged/.

    python -m venv env && env/bin/pip install numpy scipy scikit-image fast-simplification meshoptimizer xatlas pillow
    env/bin/python build.py                 every model
    env/bin/python build.py thornwolf       one
    env/bin/python build.py --sheets DIR    also save each painted texture, to look at
"""
import importlib
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src' / 'models' / 'rigged'
sys.path.insert(0, str(HERE))

args = sys.argv[1:]
sheets = None
if '--sheets' in args:
    i = args.index('--sheets')
    sheets = Path(args[i + 1])
    del args[i:i + 2]
names = args or sorted(p.stem for p in HERE.glob('*.py') if p.stem not in ('kit', 'build', 'moves', 'bodies', 'wings', 'crawls', 'people', 'candles'))
OUT.mkdir(parents=True, exist_ok=True)
for name in names:
    model = importlib.import_module(name).model()
    data, colour = model.build()
    (OUT / f'{name}.glb').write_bytes(data)
    if sheets:
        Image.fromarray(colour).save(sheets / f'{name}.png')
    print(f'{name}: {model.stats}, {len(data) / 1024:.0f} KB')
