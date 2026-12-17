from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/ancient-persian-art-of-war/index.html'); pg.wait_for_timeout(500)
    pg.evaluate("()=>{PB.game.save.unlocked=['scimitar','mace','khanjars','halberd']; }")
    pg.evaluate("""()=>{const g=PB.game,In=PB.Input; g.startStage(4); g.introT=0;
      window.log=[]; window.ph=1; window.maxHp=0;
      window.bot=()=>{ const h=g.hero, B=g.enemies.filter(e=>e.state!=='dead'); const t=B.sort((a,c)=>Math.abs(a.x-h.x)-Math.abs(c.x-h.x))[0];
        const M={left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',light:'KeyJ',heavy:'KeyK',block:'KeyL',roll:'Space'}; const P=k=>In._press(M[k]); for(const k of Object.values(M)) In._release(k);
        if(!t){ P('right'); return; }
        const dx=t.x-h.x, dy=t.y-h.y;
        if(Math.abs(dy)>5) P(dy>0?'down':'up');
        if(Math.abs(dx)>26) P(dx>0?'right':'left');
        else if(g.clock%12<6) P(g.clock%36<24?'light':'heavy');
        if(t.state==='telegraph' && Math.abs(dx)<50 && g.clock%5==0) P('roll');
      };}""")
    for chunk in range(40):
        s=pg.evaluate("""()=>{const g=PB.game; for(let k=0;k<120;k++){ if(g.scene!=='play')break; window.bot(); g.update(); }
          const v=g.enemies.find(e=>e.def.boss); return {scene:g.scene, t:g.stats.time, hp:g.hero.hp, boss:v&&[v.hp,v.state,v.phase,Math.round(v.guard)], adds:g.enemies.length}}""")
        if chunk%3==0 or s['scene']!='play': print(chunk,s)
        if chunk==6: pg.screenshot(path='boss_a.png')
        if chunk==14: pg.screenshot(path='boss_b.png')
        if s['scene']!='play': break
    pg.screenshot(path='boss_end.png')
    print('errors:',errs or 'none'); b.close()
