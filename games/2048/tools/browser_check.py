#!/usr/bin/env python3
"""
browser_check.py: plays the built game in headless Chromium (vite preview on :4173, DareHop
debug mode) and saves screenshots of every screen and popup in landscape and portrait.
Usage: python3 tools/browser_check.py [out_dir]
"""
import sys
import os
from playwright.sync_api import sync_playwright

URL = "http://localhost:4173/"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"
os.makedirs(OUT, exist_ok=True)
errors = []

SET_BOARD = """([rows]) => {
  const h = window.__g2048; const g = h.game; let id = 9000;
  g.cells = rows.flat().map(v => v ? { id: id++, v } : null); g.nextId = id;
  g.maxTile = Math.max(...rows.flat()); h.render(); h.updateHud();
}"""


def run(name, w, h):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=True)
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(f"{name} console {m.type}: {m.text}") if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(f"{name} pageerror: {e}"))
        pg.goto(URL)
        pg.wait_for_timeout(900)
        shot = lambda s: pg.screenshot(path=f"{OUT}/{name}-{s}.png")
        shot("01-home")
        pg.click(".size-card >> nth=1")  # 4x4
        pg.wait_for_timeout(500)
        shot("02-howto")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        shot("03-game-start")
        for k in ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"] * 6:
            pg.keyboard.press(k)
            pg.wait_for_timeout(60)
        pg.wait_for_timeout(400)
        shot("04-after-moves")
        moves = pg.evaluate("window.__g2048.game.moves")
        # swipe with touch
        before = moves
        box = pg.locator("#board").bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        for dx, dy in [(-120, 0), (0, 120), (120, 0), (0, -120)]:
            pg.evaluate("""([x, y, dx, dy]) => {
              const el = document.getElementById('board');
              const t0 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
              const t1 = new Touch({ identifier: 1, target: el, clientX: x + dx, clientY: y + dy });
              el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t0], changedTouches: [t0] }));
              el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1], changedTouches: [t1] }));
              el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t1] }));
            }""", [cx, cy, dx, dy])
            pg.wait_for_timeout(150)
        after_swipe = pg.evaluate("window.__g2048.game.moves")
        print(name, "moves after keys", moves, "after swipes", after_swipe)
        # settings
        pg.click("#btn-settings")
        pg.wait_for_timeout(300)
        shot("05-settings")
        pg.keyboard.press("Escape")
        # confirm new game
        pg.keyboard.press("KeyR")
        pg.wait_for_timeout(300)
        shot("06-confirm-new")
        pg.keyboard.press("Escape")
        # big tiles board
        pg.evaluate(SET_BOARD, [[[2, 4, 8, 16], [32, 64, 128, 256], [512, 1024, 2048, 4096], [8192, 16384, 32768, 65536]]])
        pg.wait_for_timeout(300)
        shot("07-all-tiles")
        # win
        pg.evaluate(SET_BOARD, [[[1024, 1024, 0, 0], [8, 4, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0]]])
        pg.keyboard.press("ArrowLeft")
        pg.wait_for_timeout(250)
        shot("08-win-merge")
        pg.wait_for_timeout(2200)
        shot("09-win")
        pg.click("[data-a=keep]")
        pg.wait_for_timeout(300)
        undos = pg.evaluate("window.__g2048.game.undos")
        print(name, "undos after win", undos)
        # game over
        rows = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 8, 16, 32]]
        for _ in range(60):
            pg.evaluate(SET_BOARD, [rows])
            pg.keyboard.press("ArrowLeft")
            pg.wait_for_timeout(30)
            if pg.evaluate("window.__g2048.game.over"):
                break
            pg.evaluate("window.__g2048.game.undos += 0")
        pg.wait_for_timeout(2300)
        shot("10-game-over")
        # pause from DareHop
        pg.evaluate("window.DareHop && DareHop.debug && DareHop.debug.emit('pause', {reason:'hidden'})")
        pg.wait_for_timeout(200)
        shot("11-paused")
        pg.evaluate("window.DareHop && DareHop.debug && DareHop.debug.emit('resume')")
        pg.wait_for_timeout(200)
        # try again, then reload continues
        pg.click("[data-a=new]")
        pg.wait_for_timeout(300)
        for k in ["ArrowLeft", "ArrowUp", "ArrowRight"]:
            pg.keyboard.press(k)
            pg.wait_for_timeout(120)
        state = pg.evaluate("JSON.stringify(window.__g2048.game.cells.map(t => t ? t.v : 0)) + '|' + window.__g2048.game.score + '|' + window.__g2048.game.moves")
        pg.wait_for_timeout(500)
        pg.reload()
        pg.wait_for_timeout(900)
        shot("12-home-continue")
        pg.click(".size-card >> nth=1")
        pg.wait_for_timeout(400)
        state2 = pg.evaluate("JSON.stringify(window.__g2048.game.cells.map(t => t ? t.v : 0)) + '|' + window.__g2048.game.score + '|' + window.__g2048.game.moves")
        print(name, "reload keeps game:", state == state2, state, state2)
        # other sizes
        for i, n in [(0, 3), (2, 5), (3, 6)]:
            pg.click("#btn-home")
            pg.wait_for_timeout(300)
            pg.click(f".size-card >> nth={i}")
            pg.wait_for_timeout(500)
            for k in ["ArrowLeft", "ArrowDown"] * 4:
                pg.keyboard.press(k)
                pg.wait_for_timeout(40)
            pg.wait_for_timeout(300)
            shot(f"13-size-{n}")
        pg.click("#btn-home")
        pg.wait_for_timeout(300)
        shot("14-home-after")
        b.close()


run("land", 1280, 720)
run("port", 390, 844)
run("small", 360, 640)
run("short", 844, 390)
print("errors:", errors if errors else "none")
