from playwright.sync_api import sync_playwright
errs=[]
JS_SETUP="""()=>{ window.T={ arena(stage){ const g=PB.game; g.startStage(stage||0); g.introT=0; g.waves.length=0; g.enemies.length=0; for(let k=0;k<3;k++)g.update(); const h=g.hero; h.x=g.cam+100; h.y=140; h.face=1; return g; },
 spawn(type,dx,dy){ const g=PB.game,h=g.hero; const e=g.spawnEnemy(type,'right',dy??h.y,h.x); e.x=h.x+dx; e.y=dy??h.y; e.state='idle'; e.t=0; e.face=-1; e.cd=9999; return e; },
 tick(n){ for(let i=0;i<n;i++) PB.game.update(); },
 press(k){ PB.Input._press(k)}, rel(k){PB.Input._release(k)} }; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':960,'height':540})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/ancient-persian-art-of-war/index.html'); pg.wait_for_timeout(400)
    pg.evaluate(JS_SETUP)
    # A: arrow parry reflect
    print('A arrow', pg.evaluate("""()=>{const g=T.arena(1),h=g.hero; const e=T.spawn('guard',90); e.def; g.hero.face=1;
      g.projectiles.push({x:h.x+22,y:h.y,vx:-2.8,kind:'arrow',owner:'enemy',dmg:9,kb:2.4,t:0}); const hp0=e.hp, hh=h.hp;
      T.press('KeyL'); let refl=false; for(let k=0;k<40;k++){ T.tick(1); if(g.projectiles.some(p=>p.reflected)) refl=true; }
      T.rel('KeyL'); T.tick(40); return {refl, heroHpLost:hh-h.hp, enemyHpLost:hp0-e.hp}}"""))
    # B: arrow hits unblocked
    print('B arrow-hit', pg.evaluate("""()=>{const g=T.arena(1),h=g.hero; g.projectiles.push({x:h.x+20,y:h.y,vx:-2.8,kind:'arrow',owner:'enemy',dmg:9,kb:2.4,t:0}); const hh=h.hp; T.tick(30); return {lost:hh-h.hp}}"""))
    # C: armor: brute light hit soak
    print('C armor', pg.evaluate("""()=>{const g=T.arena(1),h=g.hero; const e=T.spawn('brute',22); const hp0=e.hp, ar=e.armored; T.press('KeyJ'); T.tick(2); T.rel('KeyJ'); T.tick(25); const afterLight={lost:hp0-e.hp, state:e.state, armored:e.armored};
      T.tick(30); h.x=e.x-22; h.face=1; e.state='idle'; T.press('KeyK'); T.tick(2); T.rel('KeyK'); T.tick(30); return {ar, afterLight, afterHeavy:{lost:hp0-e.hp, armored:e.armored, state:e.state}}}"""))
    # D: juggernaut slam telegraph -> hurts if standing, safe if rolled
    print('D slam', pg.evaluate("""()=>{const g=T.arena(3),h=g.hero; const e=T.spawn('juggernaut',24); e.cd=0; let seen=[]; const hh=h.hp; for(let k=0;k<160;k++){ T.tick(1); if(!seen.includes(e.state)) seen.push(e.state);} return {seen,lost:hh-h.hp}}"""))
    print('D2 slam-roll', pg.evaluate("""()=>{const g=T.arena(3),h=g.hero; const e=T.spawn('juggernaut',24); e.cd=0; const hh=h.hp; let rolled=false; for(let k=0;k<160;k++){ if(e.state==='telegraph'&&!rolled&&e.t>35){T.press('Space');T.tick(1);T.rel('Space');rolled=true;continue;} T.tick(1);} return {rolled,lost:hh-h.hp}}"""))
    # E: duelist evade
    print('E duelist', pg.evaluate("""()=>{const g=T.arena(2),h=g.hero; const e=T.spawn('duelist',22); let seen=new Set(); for(let n=0;n<6;n++){ T.press('KeyJ'); T.tick(2); T.rel('KeyJ'); for(let k=0;k<20;k++){T.tick(1); seen.add(e.state); h.x=e.x-22;} } return [...seen]}"""))
    # F: censer blast
    print('F censer', pg.evaluate("""()=>{const g=T.arena(3),h=g.hero; const e=T.spawn('censer',20); const hh=h.hp; g.damageEnemy(e,9999,{from:h,def:{hitstop:0,kb:0},cx:e.x,cy:e.y}); T.tick(90); return {lost:hh-h.hp, state:e.state}}"""))
    print('errors:',errs or 'none'); b.close()
