from playwright.sync_api import sync_playwright
errs=[]
URL='file:///home/claude/ancient-persian-art-of-war/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    # select scene
    pg.evaluate("()=>{const g=PB.game; g.openSelect(); for(let i=0;i<20;i++) g.update();}"); pg.wait_for_timeout(100)
    pg.screenshot(path='sel1.png')
    pg.evaluate("()=>{PB.game.save.cleared=[1,2,3,4]; PB.game.save.medals={1:'GOLD',2:'SILVER',3:'BRONZE'}; PB.game.selIdx=4; PB.game.update();}"); pg.wait_for_timeout(100)
    pg.screenshot(path='sel2.png')
    # clear cards
    for i,name in [(0,'c1'),(3,'c4'),(4,'c5')]:
        r=pg.evaluate("""(i)=>{const g=PB.game; g.startStage(i); g.introT=0; for(let k=0;k<5;k++)g.update(); g.enemies.length=0; g.waveIdx=g.waves.length; g.clearT=1; g.update(); for(let k=0;k<120;k++) g.update(); return g.scene;}""",i)
        print(name,r); pg.wait_for_timeout(100); pg.screenshot(path=name+'.png')
    # boss
    pg.evaluate("()=>{const g=PB.game; g.startStage(4); g.introT=0; for(let k=0;k<60;k++) g.update();}"); pg.wait_for_timeout(100)
    pg.screenshot(path='boss1.png')
    print(pg.evaluate("()=>{const g=PB.game; for(let k=0;k<600;k++) g.update(); const v=g.enemies.find(e=>e.def.boss); return {scene:g.scene, boss: v&&{hp:v.hp,st:v.state,ph:v.phase,guard:v.guard}, hero:g.hero.hp, n:g.enemies.length}}"))
    pg.screenshot(path='boss2.png')
    print('errors:',errs or 'none'); b.close()
