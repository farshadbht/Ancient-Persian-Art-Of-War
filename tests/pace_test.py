from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/ancient-persian-art-of-war/index.html'); pg.wait_for_timeout(400)
    pg.evaluate("""()=>{const g=PB.game,In=PB.Input; const M={left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',light:'KeyJ',heavy:'KeyK',block:'KeyL',roll:'Space'};
      const P=k=>In._press(M[k]);
      window.bot=()=>{ const h=g.hero, B=g.enemies.filter(e=>e.state!=='dead'); const t=B.sort((a,c)=>Math.abs(a.x-h.x)-Math.abs(c.x-h.x))[0];
        for(const k of Object.values(M)) In._release(k);
        if(!t){ P('right'); return; }
        const dx=t.x-h.x, dy=t.y-h.y;
        if(Math.abs(dy)>5) P(dy>0?'down':'up');
        if(Math.abs(dx)>26) P(dx>0?'right':'left');
        else if(g.clock%12<6) P(g.clock%36<24?'light':'heavy');
        const th=B.find(e=>e.state==='telegraph'&&Math.abs(e.x-h.x)<(e.atk&&e.atk.reach||30)+22&&Math.abs(e.y-h.y)<12);
        if(th){ const left=(th.atk.startup)-th.t; if(th.atk.kind==='slam'||th.atk.kind==='dash'){ if(left<10) P('roll'); } else if(left<=7){ for(const k of Object.values(M)) In._release(k); P('block'); } } }; }""")
    for i in range(4):
        r=pg.evaluate("""(i)=>{const g=PB.game; g.startStage(i); g.introT=0; let n=0; for(;n<9000&&g.scene==='play';n++){ window.bot(); g.update(); }
          return {stage:i+1, scene:g.scene, secs:Math.round(g.stats.time/60), hpLeft:g.hero.hp, kills:g.stats.kills, dmg:g.stats.damage, pickups:g.pickups.length}}""",i)
        print(r)
    print('errors:',errs or 'none'); b.close()
