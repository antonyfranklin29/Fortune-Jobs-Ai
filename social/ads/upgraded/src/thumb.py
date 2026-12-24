"""Cover frame: repo logo + hook text, content kept inside the 4:5 grid crop."""
import sys
sys.path.insert(0, str(__import__('pathlib').Path(__file__).parent))
import cairocffi as cairo
import render_ad as R
surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, R.W, R.H)
ctx = cairo.Context(surf)
ctx.set_source_surface(R.make_background(), 0, 0); ctx.paint()
R.draw_particles(ctx, 3.0)
R.glow(ctx, 540, 560, 380, R.GOLD, 0.25)
R.draw_logo(ctx, 540, 560, 230)
R.draw_text(ctx, R.wordmark(70), 70, 540, 760, 1.0, 800)
HOOK = sys.argv[2] if len(sys.argv) > 2 else "Applied to a hundred jobs and heard nothing back?"
SUB = sys.argv[3] if len(sys.argv) > 3 else "Check your ATS score free"
NOTE = sys.argv[4] if len(sys.argv) > 4 else ""
lines = R.wrap_lines(HOOK, 88, 800, 920)
for i, line in enumerate(lines):
    R.draw_text(ctx, line, 88, 540, 930 + i * 102, 1.0, 800)
y = 930 + len(lines) * 102 + 50
R.draw_text(ctx, ((SUB, R.GOLD_L),), 60, 540, y, 1.0, 750)
R.draw_text(ctx, (("fortunejobsai.com", R.WHITE),), 44, 540, y + 92, 0.85, 600)
if NOTE:
    R.draw_text(ctx, NOTE, 26, 540, y + 170, 0.8, 500)
surf.write_to_png(sys.argv[1])
