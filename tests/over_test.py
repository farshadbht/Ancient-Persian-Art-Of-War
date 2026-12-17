from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file:///home/claude/ancient-persian-art-of-war/index.html'); pg.wait_for_timeout(400)
    pg.evaluate("()=>{const g=PB.game; g.startStage(1); g.introT=0; for(let k=0;k<5;k++)g.update(); g.stats.kills=4; g.stats.score=700; g.hero.hp=0; g.killHero(); for(let k=0;k<260;k++) g.update(); g.clock=0;}")
    pg.wait_for_timeout(150); pg.screenshot(path='over.png')
    print(pg.evaluate("()=>{const g=PB.game; PB.Input._press('Enter'); PB.Input._release('Enter'); for(let k=0;k<5;k++)g.update(); return [g.scene,g.stage.id,g.hero.hp]}"))
    print('errors:',errs or 'none'); b.close()
