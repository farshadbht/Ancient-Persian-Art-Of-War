from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/ancient-persian-art-of-war/index.html'); pg.wait_for_timeout(500)
    out={}
    for i in range(5):
        out[i]=pg.evaluate("""(i)=>{ const g=PB.game; g.startStage(i); g.introT=0; let n=0; for(;n<300;n++) g.update(); return {scene:g.scene, enemies:g.enemies.length}; }""",i)
    out['spawnAll']=pg.evaluate("""()=>{ const g=PB.game; g.startStage(4); g.introT=0; const r={}; for(const t of Object.keys(PB.CONFIG.enemies)){ try{ g.spawnEnemy(t,'right',140,0); for(let k=0;k<200;k++) g.update(); r[t]='ok'; }catch(e){ r[t]='ERR '+e.message; } } return r; }""")
    print(out); print('errors:',errs or 'none'); b.close()
