# A realistic browse of Home on the TV: ~60 presses, mostly along rows, some between rows, with rests
# from a quick skim to watching a preview; then every press's press-to-frame from the worker's perf lines.
import json, os, random, re, sys, time, urllib.request
TV = 'http://%s:8643' % os.environ['TV']  # the TV's address (see .env.example)
CODES = {'left': 37, 'right': 39, 'up': 38, 'down': 40}
def log():
    with urllib.request.urlopen(TV + '/api/log', timeout=5) as r: return json.load(r)
def press(name):
    urllib.request.urlopen(urllib.request.Request(TV + '/api/remote', data=str(CODES[name]).encode(), method='POST'), timeout=3).read()
rng = random.Random(7)
start = log()[-1]['at']
col, row = 0, 0
for i in range(60):
    if rng.random() < 0.2 and row < 6: k = 'down'; row += 1
    elif rng.random() < 0.1 and row > 0: k = 'up'; row -= 1
    elif col > 8 or (col > 0 and rng.random() < 0.25): k = 'left'; col -= 1
    else: k = 'right'; col += 1
    press(k)
    time.sleep(rng.choice([0.25, 0.35, 0.6, 1.2, 1.8, 2.8, 3.5, 4.5, 6.0]))
time.sleep(2)
lines = [e['message'] for e in log() if e['at'] > start and e['message'].startswith('perf') and 'press to frame' in e['message']]
vals, slow, keys = [], 0, 0
for m in lines:
    k = int(re.search(r'perf: (\d+) key', m).group(1)); keys += k
    p50, p95, mx = map(int, re.search(r'press to frame p50 (\d+) ms, p95 (\d+) ms, max (\d+) ms', m).groups())
    vals.append((k, p50, p95, mx)); slow += int(re.search(r'moving \d+ frames, p50 \d+ ms, p95 \d+ ms, (\d+) over', m).group(1))
mx = sorted(v[3] for v in vals)
print(f'{len(lines)} bursts, {keys} presses; per-burst worst press-to-frame: median {mx[len(mx)//2]} ms, 90th {mx[int(len(mx)*0.9)]} ms, max {mx[-1]} ms; bursts with a press over 100 ms: {sum(m > 100 for m in mx)}; over 50 ms: {sum(m > 50 for m in mx)}; frames over 33 ms while moving: {slow}')
print('per burst (keys, p50, p95, max):', vals)
