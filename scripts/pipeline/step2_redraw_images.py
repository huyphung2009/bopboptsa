"""Vision classification; controlled matplotlib renderer in a timed subprocess."""
import json
import subprocess
import sys
from pathlib import Path
from common import *

def render(spec, target):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(8, 6), facecolor='white')
    series = spec.get('series', [])
    if not series or len(series) > 100:
        raise ValueError('No trustworthy numeric series')
    for item in series:
        x, y = item['x'], item['y']
        if len(x) != len(y) or len(x) > 10000:
            raise ValueError('Invalid numeric series')
        if any(not isinstance(v, (int, float)) or isinstance(v, bool) for v in [*x, *y]):
            raise ValueError('Numeric coordinates required')
        kind = item.get('kind', 'line')
        if kind not in {'line', 'bar', 'scatter'}:
            raise ValueError('Unsupported plot type')
        getattr(ax, 'plot' if kind == 'line' else kind)(x, y, label=item.get('label', ''))
    ax.set(xlabel=spec.get('xlabel', ''), ylabel=spec.get('ylabel', ''), title=spec.get('title', ''))
    if spec.get('equal_aspect'):
        ax.set_aspect('equal', adjustable='datalim')
    if any(s.get('label') for s in series):
        ax.legend()
    ax.grid(alpha=.2)
    fig.tight_layout()
    fig.savefig(target, dpi=220, facecolor='white')
    plt.close(fig)

def process_image(image, context, cfg):
    from PIL import Image
    source = Path(image['_local'])
    public = Path(cfg['PUBLIC_IMG_DIR']) / 'pipeline'
    public.mkdir(parents=True, exist_ok=True)
    target = public / source.name
    with Image.open(source) as bitmap:
        bitmap.convert('RGB').save(target)
    image.update(url='/pipeline/' + target.name, is_redrawn=False, needs_manual_check=False)
    try:
        result = chat_json(cfg, '''Classify this exam image. Return {classification:"CLEAN"|"CHART_WATERMARKED"|"COMPLEX_ILLUSTRATION", confident:boolean, spec:{title,xlabel,ylabel,equal_aspect,series:[{kind:"line"|"bar"|"scatter",x:[number],y:[number],label}]}}. For watermarked charts/graphs/geometry recover exact data or sample exact equations into numeric series. If data cannot be recovered confidently set confident=false. No executable code. Context: ''' + context, image=source, retries=2)
        kind = result.get('classification')
        if kind == 'CLEAN':
            image['needs_manual_check'] = not result.get('confident', False)
        elif kind == 'CHART_WATERMARKED' and result.get('confident'):
            spec_path = source.with_suffix('.plot.json')
            write(spec_path, result['spec'])
            redrawn = public / (source.stem + '_redrawn.png')
            for attempt in range(3):
                try:
                    subprocess.run([sys.executable, str(Path(__file__).resolve()), '--render', str(spec_path), str(redrawn)], check=True, timeout=45, capture_output=True)
                    with Image.open(redrawn) as bitmap:
                        bitmap.verify()
                    image.update(url='/pipeline/' + redrawn.name, is_redrawn=True, needs_manual_check=True)
                    break
                except (subprocess.SubprocessError, OSError, ValueError):
                    if attempt == 2:
                        raise ValueError('Redraw failed')
        else:
            image['needs_manual_check'] = True
    except Exception:
        image['needs_manual_check'] = True
    return image

def run(cfg):
    require(cfg, 'PUBLIC_IMG_DIR', 'VISION_API_KEY')
    for path in stage_files(cfg, 'step1'):
        output = Path(cfg['OUTPUT_JSON_DIR']) / '.work' / 'step2' / path.name
        if output.exists():
            continue
        exam = read(path)
        for item in records(exam):
            context = item.get('content', '')
            if item.get('question_id') and item.get('passage_id'):
                context += '\n' + next((p.get('content', '') for s in exam['sections'] for p in s.get('passages', []) if p['passage_id'] == item['passage_id']), '')
            for image in item.get('images', []):
                process_image(image, context, cfg)
        write(output, exam)

if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == '--render':
        render(read(sys.argv[2]), sys.argv[3])
    else:
        run(config())
