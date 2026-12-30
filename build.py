"""Builds dist/ascii-dimension.html (single file, runs anywhere offline)
and copies the game into the Android project.  Usage: python3 build.py"""
import pathlib, re, shutil
root = pathlib.Path(__file__).parent
src = root / 'src'
html = (src / 'index.html').read_text()
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '').replace('<link rel="icon" href="icons/icon-192.png">\n', '')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (src / 'style.css').read_text() + '</style>')
html = re.sub(r'<script src="(js/[a-z]+\.js)"></script>', lambda m: '<script>\n' + (src / m.group(1)).read_text() + '</script>', html)
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'ascii-dimension.html').write_text(html)
www = root / 'android' / 'app' / 'src' / 'main' / 'assets' / 'www'
shutil.rmtree(www, ignore_errors=True)
shutil.copytree(src, www, ignore=shutil.ignore_patterns('sw.js', 'manifest.webmanifest'))
print('built', len(html), 'bytes')
