import asyncio, json, re, sys
from playwright.async_api import async_playwright

"""End-to-end-Test der Schach-App.
Start: im Repo-Ordner `python3 -m http.server 8790`, dann `python3 tests/e2e.py`.
Google-Anmeldung, Google Drive und Chess.com werden im Test nachgestellt (kein Netz nötig)."""
import os
BASE = os.environ.get('BASE', 'http://127.0.0.1:8790/')
SHOTS = os.environ.get('SHOTS', '/tmp')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
def pgn(w, b, res, term, link, moves):
    return (f'[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2026.12.17"]\n[White "{w}"]\n[Black "{b}"]\n[Result "{res}"]\n'
            f'[WhiteElo "800"]\n[BlackElo "790"]\n[TimeControl "600"]\n[Termination "{term}"]\n[Link "{link}"]\n\n{moves} {res}')
parts = [
    pgn('tester', 'gegner1', '1-0', 'tester won by checkmate', 'https://www.chess.com/game/live/111', '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'),
    pgn('gegner2', 'tester', '0-1', 'tester won by checkmate', 'https://www.chess.com/game/live/222', '1. f3 e5 2. g4 Qh4#'),
    pgn('tester', 'gegner3', '1/2-1/2', 'Game drawn by agreement', 'https://www.chess.com/game/live/333', '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O'),
]
CC = {'games': []}
for i, p in enumerate(parts):
    link = re.search(r'\[Link "([^"]+)"\]', p).group(1)
    g = {'url': 'https://www.chess.com/game/live/9000%d' % i, 'pgn': p, 'rules': 'chess'}
    if i < 2: g['accuracies'] = {'white': 71.3 + i, 'black': 64.2}
    CC['games'].append(g)

DRIVE = {'files': {}}  # id -> text
FAKE_GIS = "window.google={accounts:{oauth2:{initTokenClient(c){return{requestAccessToken(){setTimeout(()=>c.callback({access_token:'tok123',expires_in:3600}),30);}}},revoke(t,cb){cb&&cb();}}}};"

async def drive(route):
    req = route.request; url = req.url; m = req.method
    if 'gsi/client' in url:
        return await route.fulfill(status=200, content_type='text/javascript', body=FAKE_GIS)
    if 'drive/v3/files?' in url and m == 'GET':
        fl = [{'id': k} for k in DRIVE['files']]
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'files': fl}))
    mm = re.search(r'/drive/v3/files/([^?]+)\?alt=media', url)
    if mm and m == 'GET':
        if mm.group(1) not in DRIVE['files']: return await route.fulfill(status=404, body='')
        return await route.fulfill(status=200, content_type='application/json', body=DRIVE['files'][mm.group(1)])
    mm = re.search(r'/upload/drive/v3/files/([^?]+)\?uploadType=media', url)
    if mm and m == 'PATCH':
        DRIVE['files'][mm.group(1)] = req.post_data
        return await route.fulfill(status=200, content_type='application/json', body='{}')
    if 'uploadType=multipart' in url and m == 'POST':
        body = req.post_data_buffer.decode('utf-8')
        jsons = re.findall(r'\r\n\r\n(\{.*?\})\r\n--', body, flags=re.S)
        DRIVE['files']['f1'] = jsons[-1]
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'id': 'f1'}))
    return await route.fulfill(status=500, body='unexpected ' + m + ' ' + url)

async def chesscom(route):
    if '/games/' in route.request.url:
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps(CC))
    return await route.fulfill(status=404, body='{}')

async def ctx_for(b, **kw):
    ctx = await b.new_context(**kw)
    await ctx.route('https://accounts.google.com/**', drive)
    await ctx.route('https://www.googleapis.com/**', drive)
    await ctx.route('https://api.chess.com/**', chesscom)
    await ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    return ctx

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None, args=['--no-sandbox'])
        ctx = await ctx_for(b, viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(BASE); await pg.wait_for_timeout(1500)
        print('store', await pg.evaluate("document.getElementById('storeNote').textContent"))
        # online import
        await pg.fill('#accIn', 'tester')
        await pg.click('#ccLoad'); await pg.wait_for_timeout(800)
        print('picker', await pg.is_visible('#modal'), (await pg.text_content('#mBody h2')))
        await pg.click('#pkLast'); await pg.wait_for_timeout(100); await pg.click('#pkGo'); await pg.wait_for_timeout(1200)
        await pg.click('#libBtn'); await pg.wait_for_timeout(400)
        rows = await pg.evaluate("[...document.querySelectorAll('#gameList .gi')].map(e=>e.innerText.replace(/\\s+/g,' '))")
        print('rows', len(rows)); [print('  ', r[:140]) for r in rows]
        # open first game: variation from the start position + arrow inside it
        await pg.click('#gameList .gi'); await pg.wait_for_timeout(500)
        await pg.keyboard.press('Home'); await pg.wait_for_timeout(150)
        await pg.click('#board [data-sq="a2"]'); await pg.click('#board [data-sq="a3"]'); await pg.wait_for_timeout(200)
        await pg.click('#board [data-sq="h7"]'); await pg.click('#board [data-sq="h6"]'); await pg.wait_for_timeout(200)
        print('in variation', await pg.is_visible('#varbar'))
        box = await pg.locator('#board [data-sq="b1"]').bounding_box(); box2 = await pg.locator('#board [data-sq="c3"]').bounding_box()
        await pg.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2); await pg.mouse.down(button='right')
        await pg.mouse.move(box2['x']+box2['width']/2, box2['y']+box2['height']/2, steps=5); await pg.mouse.up(button='right')
        await pg.wait_for_timeout(200)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        print('saved vars bar', await pg.text_content('#varSaved'))
        for i in range(7): await pg.keyboard.press('ArrowRight')
        await pg.wait_for_timeout(300)
        lab_before = await pg.text_content('#mvLabel')
        # engine lines at this position
        await pg.click('#steps button[data-ph="2"]')
        for i in range(60):
            await pg.wait_for_timeout(500)
            st = await pg.text_content('#eStat')
            if 'Tiefe 18' in st and 'läuft' not in st and '…' not in st: break
        print('engine', await pg.text_content('#eName'), '|', await pg.text_content('#eStat'), '| lines', await pg.locator('#eLines .line').count())
        await pg.wait_for_timeout(1500)
        await pg.click('#libBtn'); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1800)
        print('after reload view', await pg.evaluate("document.getElementById('ana').hidden?'lib':'ana'"), '| label', lab_before, '->', await pg.text_content('#mvLabel'))
        t0 = await pg.evaluate('performance.now()')
        await pg.wait_for_timeout(300)
        print('lines right after reload', await pg.locator('#eLines .line').count(), '| stat', await pg.text_content('#eStat'))
        await pg.keyboard.press('Home'); await pg.wait_for_timeout(300)
        print('vars after reload', await pg.text_content('#varSaved'))
        await pg.click('#varSaved [data-vl="0"]'); await pg.wait_for_timeout(300)
        print('arrow in saved variation', await pg.evaluate("document.querySelectorAll('#arrows .ua').length"))
        await pg.keyboard.press('Escape')
        await pg.screenshot(path=os.path.join(SHOTS,'e2e-analyse.png'))
        # Google Drive
        await pg.click('#optBtn'); await pg.wait_for_timeout(200)
        print('sync text', await pg.text_content('#syncTxt'))
        await pg.click('#syncGo'); await pg.wait_for_timeout(2500)
        print('after connect', await pg.text_content('#syncTxt'), '| drive files', list(DRIVE['files']), '| games in drive', len(json.loads(DRIVE['files'].get('f1','{"games":{}}'))['games']))
        await pg.click('#optClose')
        async with pg.expect_download() as dl:
            await pg.click('#libBtn'); await pg.wait_for_timeout(300); await pg.click('#bkSave')
        d = await dl.value; print('backup', d.suggested_filename)
        # second device
        ctx2 = await ctx_for(b, viewport={'width': 820, 'height': 1180})
        p2 = await ctx2.new_page(); p2.on('pageerror', lambda e: errs.append('dev2 '+str(e)))
        await p2.goto(BASE); await p2.wait_for_timeout(1500)
        print('dev2 rows before', await p2.locator('#gameList .gi').count())
        await p2.click('#optBtn'); await p2.click('#syncGo'); await p2.wait_for_timeout(2500)
        await p2.click('#optClose'); await p2.wait_for_timeout(300)
        print('dev2 rows after', await p2.locator('#gameList .gi').count(), '| toast', await p2.text_content('#toast'), '| hdr', await p2.text_content('#syncLab'))
        await p2.screenshot(path=os.path.join(SHOTS,'e2e-geraet2.png'))
        print('Fehler:', errs[:6] or 'keine'); await b.close()
        sys.exit(1 if errs else 0)

asyncio.run(main())
