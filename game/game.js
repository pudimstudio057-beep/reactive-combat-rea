/* Expedition of Ashes - complete reactive turn-based RPG prototype
 * Original code. No external assets.
 * Mechanics: turn commands + real-time parry/dodge + QTE + AP + break + multi-hit.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const ui = {
    screens: { title: $('screen-title'), map: $('screen-map'), battle: $('screen-battle'), result: $('screen-result') },
    btnNew: $('btn-new'), btnContinue: $('btn-continue'),
    mapZoneName: $('map-zone-name'), mapTitle: $('map-title'), mapGold: $('map-gold'),
    mapPath: $('map-path'), partyRoster: $('party-roster'), inventoryList: $('inventory-list'), mapLog: $('map-log'),
    btnMapSave: $('btn-map-save'), btnMapMenu: $('btn-map-menu'),
    battleZone: $('battle-zone'), battleTitle: $('battle-title'), battleTurn: $('battle-turn'),
    btnBattleSpeed: $('btn-battle-speed'),
    enemiesPanel: $('enemies-panel'), heroesPanel: $('heroes-panel'),
    phase: $('phase'), prompt: $('prompt'), result: $('result'), combo: $('combo-indicator'),
    track: $('timing-track'), cursor: $('cursor'), marker: $('marker-impact'),
    zoneDodge: $('zone-dodge'), zoneParry: $('zone-parry'),
    timingTitle: $('timing-title'), timingHint: $('timing-hint'),
    activeHeroName: $('active-hero-name'), actions: $('actions'), subactions: $('subactions'),
    log: $('log'),
    resultEyebrow: $('result-eyebrow'), resultTitle: $('result-title'), resultBody: $('result-body'), resultRewards: $('result-rewards'),
    btnResultContinue: $('btn-result-continue'), btnResultRetry: $('btn-result-retry'), btnResultTitle: $('btn-result-title'),
  };

  const CFG = {
    maxAp: 6,
    parryWindow: 0.075,
    dodgeWindow: 0.16,
    qteWindow: 0.09,
    qteImpactAt: 0.78,
    impactAt: 0.82,
    baseWindup: 1100,
  };

  const HERO_DEFS = [
    { id:'gustave', name:'Gustave', role:'Espadachim', maxHp:120, ap:3, color:'hero',
      skills:[
        { id:'overcharge', name:'Sobrecarga', key:'2', cost:3, type:'skill', target:'enemy', desc:'Golpe pesado com QTE (alto dano).', power:2.2, qte:true },
        { id:'mark', name:'Marcar', key:'3', cost:1, type:'skill', target:'enemy', desc:'Marca o alvo: próximo dano +60%.', power:0.6, qte:false, apply:{marked:2} },
      ] },
    { id:'lune', name:'Lune', role:'Maga', maxHp:90, ap:4, color:'hero',
      skills:[
        { id:'flare', name:'Chama', key:'2', cost:2, type:'skill', target:'enemy', desc:'Dano mágico com QTE.', power:1.8, qte:true, magic:true },
        { id:'mend', name:'Curar', key:'3', cost:2, type:'skill', target:'ally', desc:'Cura um aliado em 30 HP.', heal:30 },
      ] },
    { id:'maelle', name:'Maelle', role:'Duelista', maxHp:100, ap:3, color:'hero',
      skills:[
        { id:'fleuret', name:'Estocada', key:'2', cost:1, type:'skill', target:'enemy', desc:'Golpe rápido (ganha +1 AP).', power:1.2, qte:true, gainAp:1 },
        { id:'rupture', name:'Ruptura', key:'3', cost:3, type:'skill', target:'enemy', desc:'Dano alto e +dano em alvos quebrados.', power:1.7, qte:true, breakBonus:1.5 },
      ] },
  ];

  const ITEM_DEFS = {
    potion: { id:'potion', name:'Poção', desc:'Cura 35 HP', heal:35, target:'ally' },
    ether:  { id:'ether',  name:'Éter',  desc:'Restaura 2 AP', ap:2, target:'ally' },
    bomb:   { id:'bomb',   name:'Bomba', desc:'20 dano em um inimigo', damage:20, target:'enemy' },
  };

  function makeEnemy(def) {
    return { uid: uid(), id:def.id, name:def.name, maxHp:def.hp, hp:def.hp, atk:def.atk, breakMax:def.breakMax||100, break:0, stunned:false, status:{}, moves:def.moves, gold:def.gold||10, xp:def.xp||10, boss:!!def.boss, art:def.art||'wraith' };
  }

  const ENEMY_DEFS = {
    wraith: () => makeEnemy({ id:'wraith', name:'Espectro', hp:70, atk:12, gold:12, xp:12, moves:[
      { name:'Garra', hits:1, damage:14, windup:1100, tell:'Um corte rápido!' },
      { name:'Investida', hits:1, damage:22, windup:1500, tell:'Ele recua para investir...' },
    ]}),
    lancer: () => makeEnemy({ id:'lancer', name:'Lanceiro', hp:90, atk:13, gold:18, xp:18, breakMax:100, moves:[
      { name:'Estocada Dupla', hits:2, damage:12, windup:1050, tell:'Duas estocadas em sequência!' },
      { name:'Lança Giratória', hits:3, damage:9, windup:900, tell:'Três golpes rápidos!' },
    ]}),
    sentinel: () => makeEnemy({ id:'sentinel', name:'Sentinela', hp:150, atk:16, gold:30, xp:30, breakMax:120, moves:[
      { name:'Golpe Pesado', hits:1, damage:30, windup:1700, tell:'Um golpe esmagador!' },
      { name:'Combo de Escudo', hits:2, damage:16, windup:1200, tell:'Dois impactos de escudo!' },
      { name:'Terremoto', hits:3, damage:11, windup:1000, tell:'O chão treme... três impactos!' },
    ]}),
    shade: () => makeEnemy({ id:'shade', name:'A Sombra da Pintora', hp:260, atk:18, gold:80, xp:80, breakMax:140, boss:true, moves:[
      { name:'Pincelada Cortante', hits:2, damage:14, windup:1000, tell:'Duas pinceladas cortantes!' },
      { name:'Tinta Corrosiva', hits:3, damage:10, windup:900, tell:'Três borrifos de tinta!' },
      { name:'Ruptura Final', hits:4, damage:11, windup:850, tell:'Quatro golpes! Concentre-se!' },
      { name:'Golpe da Ruína', hits:1, damage:38, windup:1800, tell:'Um ataque devastador!' },
    ]}),
  };

  const NODES = [
    { id:'n1', type:'battle', name:'Praia Cinzenta', desc:'Espectros vagam pela névoa.', enemies:['wraith','wraith'], story:'A Expedição chega à Praia Cinzenta. Sombras se erguem da névoa.' },
    { id:'n2', type:'battle', name:'Passagem Partida', desc:'Um lanceiro guarda o caminho.', enemies:['wraith','lancer'], story:'Entre rochas quebradas, um lanceiro bloqueia a passagem.' },
    { id:'n3', type:'camp', name:'Acampamento', desc:'Descanse e reabasteça.', story:'Vocês montam acampamento. A fogueira afasta o frio. (+HP/AP e +1 Poção)' },
    { id:'n4', type:'battle', name:'Claustro Quebrado', desc:'Uma sentinela desperta.', enemies:['lancer','sentinel'], story:'No claustro antigo, uma sentinela de pedra desperta.' },
    { id:'n5', type:'camp', name:'Vigília', desc:'Último respiro antes do fim.', story:'A cúpula da Pintora aparece ao longe. Preparem-se. (+HP/AP e +1 Éter)' },
    { id:'n6', type:'boss', name:'A Pintora', desc:'O confronto final.', enemies:['shade','wraith'], story:'A Sombra da Pintora desce sobre a Expedição. É a hora.' },
  ];

  let G; // global game state
  let raf = null;

  function uid() { return Math.random().toString(36).slice(2,9); }
  function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }
  function rand(a,b){ return Math.floor(Math.random()*(b-a+1))+a; }
  function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function alive(arr){ return arr.filter(u=>u.hp>0); }
  function heroById(id){ return G.save.party.find(h=>h.id===id); }

  function defaultSave() {
    return {
      nodeIndex: 0,
      gold: 20,
      inventory: { potion: 2, ether: 1, bomb: 1 },
      cleared: [],
      party: HERO_DEFS.map(d => ({ id:d.id, name:d.name, role:d.role, maxHp:d.maxHp, hp:d.maxHp, ap:d.ap, maxAp:CFG.maxAp, status:{} })),
    };
  }

  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem('expedition_save')); if (s && s.party) return s; } catch(e) {}
    return null;
  }
  function persist() { localStorage.setItem('expedition_save', JSON.stringify(G.save)); }
  function clearSave() { localStorage.removeItem('expedition_save'); }

  function showScreen(name) {
    Object.values(ui.screens).forEach(s=>s.classList.remove('active'));
    ui.screens[name].classList.add('active');
  }

  function log(msg, cls) {
    const li = document.createElement('li');
    li.textContent = msg;
    if (cls) li.className = cls;
    ui.log.prepend(li);
  }
  function setResult(msg, cls) { ui.result.textContent = msg||''; ui.result.className = 'result ' + (cls||''); }
  function setPhase(label, prompt) { ui.phase.textContent = label; ui.prompt.textContent = prompt; }

  function escapeHtml(s){ return String(s).replace(/[&<>"]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]; }); }

  /* ---------- MAP ---------- */
  function openMap(message) {
    G.battle = null;
    showScreen('map');
    const node = NODES[G.save.nodeIndex] || NODES[NODES.length-1];
    ui.mapZoneName.textContent = 'A Expedição';
    ui.mapTitle.textContent = 'Mapa da Expedição';
    ui.mapGold.textContent = 'Ouro: ' + G.save.gold;
    ui.mapPath.innerHTML = '';
    NODES.forEach((n, i) => {
      const btn = document.createElement('button');
      const cleared = G.save.cleared.includes(n.id);
      const current = i === G.save.nodeIndex;
      const locked = i > G.save.nodeIndex;
      btn.className = 'node ' + n.type + (cleared?' cleared':'') + (current?' current':'') + (locked?' locked':'');
      btn.disabled = locked || cleared;
      btn.innerHTML = '<span class="n-type">' + (n.type==='boss'?'Chefe':n.type==='camp'?'Descanso':'Combate') + '</span><span class="n-name">' + escapeHtml(n.name) + '</span><span class="n-desc">' + escapeHtml(n.desc) + '</span>';
      btn.addEventListener('click', () => enterNode(i));
      ui.mapPath.appendChild(btn);
    });
    renderRoster();
    renderInventory();
    ui.mapLog.textContent = message || node.story || 'Escolha o próximo ponto da expedição.';
    persist();
  }

  function renderRoster() {
    ui.partyRoster.innerHTML = '';
    G.save.party.forEach(p => {
      const el = document.createElement('div');
      el.className = 'roster-card';
      el.innerHTML = '<div class="roster-top"><span class="roster-name">' + escapeHtml(p.name) + '</span><span class="roster-role">' + escapeHtml(p.role) + '</span></div>' +
        '<div class="roster-stats">HP ' + p.hp + '/' + p.maxHp + ' · AP ' + p.ap + '/' + p.maxAp + '</div>';
      ui.partyRoster.appendChild(el);
    });
  }
  function renderInventory() {
    ui.inventoryList.innerHTML = '';
    Object.keys(G.save.inventory).forEach(k => {
      const count = G.save.inventory[k];
      if (count <= 0) return;
      const def = ITEM_DEFS[k];
      const row = document.createElement('div');
      row.className = 'inv-item';
      row.innerHTML = '<span>' + def.name + '</span><span>x' + count + '</span>';
      ui.inventoryList.appendChild(row);
    });
    if (!ui.inventoryList.children.length) ui.inventoryList.innerHTML = '<div class="inv-item"><span>Vazio</span></div>';
  }

  function enterNode(index) {
    const node = NODES[index];
    if (!node) return;
    G.save.nodeIndex = index;
    if (node.type === 'camp') {
      G.save.party.forEach(p => { p.hp = p.maxHp; p.ap = Math.min(p.maxAp, Math.max(p.ap, 3)); p.status = {}; });
      if (node.id === 'n3') G.save.inventory.potion = (G.save.inventory.potion||0) + 1;
      if (node.id === 'n5') G.save.inventory.ether = (G.save.inventory.ether||0) + 1;
      G.save.cleared.push(node.id);
      G.save.nodeIndex = Math.min(NODES.length-1, index+1);
      persist();
      openMap(node.story);
      return;
    }
    startBattle(node);
  }

  /* ---------- BATTLE SETUP ---------- */
  function startBattle(node) {
    G.node = node;
    G.battle = {
      nodeId: node.id,
      title: node.name,
      enemies: node.enemies.map(id => ENEMY_DEFS[id]()),
      turn: 1,
      phase: 'PLAYER_TURN', // PLAYER_TURN, TARGET_SELECT, PLAYER_QTE, ENEMY_WINDUP, RESOLVE, OVER
      activeHeroIndex: 0,
      acted: {},
      pending: null, // { actorId, action, skillId, itemId, targetUid }
      qte: null,
      windup: null,
      speed: 1,
      rewards: { gold: 0, xp: 0 },
      log: [],
    };
    // reset per-battle status but keep hp/ap
    G.save.party.forEach(p => { p.status = p.status || {}; if (p.hp <= 0) p.hp = 1; });
    ui.log.innerHTML = '';
    showScreen('battle');
    ui.battleZone.textContent = node.type === 'boss' ? 'Confronto final' : 'Combate';
    ui.battleTitle.textContent = node.name;
    ui.battleTurn.textContent = 'Turno 1';
    setResult('', '');
    clearTiming();
    log(node.story);
    log('A batalha começou!', 'great');
    renderBattle();
    beginPlayerTurn();
  }

  function livingHeroes() { return G.save.party.filter(h => h.hp > 0); }
  function livingEnemies() { return G.battle.enemies.filter(e => e.hp > 0); }
  function currentHero() { return G.save.party[G.battle.activeHeroIndex]; }

  function nextLivingHeroIndex(from) {
    for (let i = from; i < G.save.party.length; i++) if (G.save.party[i].hp > 0 && !G.battle.acted[G.save.party[i].id]) return i;
    return -1;
  }

  function beginPlayerTurn() {
    if (!G.battle || G.battle.phase === 'OVER') return;
    const enemies = livingEnemies();
    const heroes = livingHeroes();
    if (!enemies.length) return victory();
    if (!heroes.length) return defeat();

    // find next hero who hasn't acted
    let idx = nextLivingHeroIndex(0);
    // if everyone acted, new round
    if (idx === -1) {
      G.battle.acted = {};
      G.battle.turn += 1;
      ui.battleTurn.textContent = 'Turno ' + G.battle.turn;
      // tick statuses / regen small ap
      G.save.party.forEach(p => {
        if (p.hp <= 0) return;
        if (p.status.marked) { p.status.marked = 0; }
        if (p.status.guard) { p.status.guard = 0; }
        // small AP regen each round
        p.ap = clamp(p.ap + 1, 0, p.maxAp);
      });
      G.battle.enemies.forEach(e => { if (e.status && e.status.marked) e.status.marked = Math.max(0, e.status.marked-1); });
      log('— Turno ' + G.battle.turn + ' —');
      idx = nextLivingHeroIndex(0);
    }
    G.battle.activeHeroIndex = idx;
    G.battle.phase = 'PLAYER_TURN';
    G.battle.pending = null;
    const hero = currentHero();
    setPhase('Turno de ' + hero.name, 'Escolha uma ação. Depois escolha o alvo.');
    ui.activeHeroName.textContent = hero.name + ' — ' + hero.role + ' (HP ' + hero.hp + '/' + hero.maxHp + ', AP ' + hero.ap + ')';
    setResult('', '');
    clearTiming();
    renderBattle();
    renderActions();
  }

  function renderActions() {
    const hero = currentHero();
    const b = G.battle;
    const disabled = !b || b.phase !== 'PLAYER_TURN' || !hero || hero.hp <= 0;
    ui.actions.innerHTML = '';
    ui.subactions.innerHTML = '';
    if (!hero) return;

    const actions = [
      { key:'1', id:'attack', name:'Ataque', desc:'Dano básico. +1 AP. QTE.', enabled: !disabled },
      { key:'2', id:'skill1', name:heroDef(hero).skills[0].name, desc:heroDef(hero).skills[0].desc + ' ('+heroDef(hero).skills[0].cost+' AP)', enabled: !disabled && hero.ap >= heroDef(hero).skills[0].cost },
      { key:'3', id:'skill2', name:heroDef(hero).skills[1].name, desc:heroDef(hero).skills[1].desc + ' ('+heroDef(hero).skills[1].cost+' AP)', enabled: !disabled && hero.ap >= heroDef(hero).skills[1].cost },
      { key:'4', id:'item', name:'Item', desc:'Usar item do inventário.', enabled: !disabled && hasUsableItem() },
    ];

    actions.forEach(a => {
      const btn = document.createElement('button');
      btn.className = 'action';
      btn.disabled = !a.enabled;
      btn.dataset.action = a.id;
      btn.innerHTML = '<span class="key">' + a.key + '</span><span class="label">' + escapeHtml(a.name) + '</span><span class="meta">' + escapeHtml(a.desc) + '</span>';
      btn.addEventListener('click', () => onAction(a.id));
      ui.actions.appendChild(btn);
    });

    // defend/skip small option
    const skip = document.createElement('button');
    skip.className = 'btn small ghost';
    skip.textContent = 'Passar turno';
    skip.disabled = disabled;
    skip.addEventListener('click', () => { if (disabled) return; log(hero.name + ' aguarda.'); commitHeroActionDone(); });
    ui.subactions.appendChild(skip);
  }

  function heroDef(hero) { return HERO_DEFS.find(d=>d.id===hero.id); }
  function hasUsableItem() { return Object.keys(G.save.inventory).some(k => G.save.inventory[k] > 0); }

  function onAction(actionId) {
    const b = G.battle;
    const hero = currentHero();
    if (!b || b.phase !== 'PLAYER_TURN' || !hero || hero.hp <= 0) return;

    if (actionId === 'attack') {
      beginTargetSelect({ actorId: hero.id, kind:'attack', name:'Ataque', power:1.0, qte:true, cost:0, gainAp:1, target:'enemy' });
      return;
    }
    if (actionId === 'skill1' || actionId === 'skill2') {
      const sdef = heroDef(hero).skills[actionId === 'skill1' ? 0 : 1];
      if (hero.ap < sdef.cost) return;
      beginTargetSelect({ actorId: hero.id, kind:'skill', skill:sdef, name:sdef.name, power:sdef.power||0, qte:!!sdef.qte, cost:sdef.cost, gainAp:sdef.gainAp||0, target:sdef.target, heal:sdef.heal||0, apply:sdef.apply||null, breakBonus:sdef.breakBonus||1, magic:!!sdef.magic });
      return;
    }
    if (actionId === 'item') {
      renderItemSelect();
      return;
    }
  }

  function renderItemSelect() {
    const b = G.battle; const hero = currentHero();
    if (!b || b.phase !== 'PLAYER_TURN') return;
    ui.subactions.innerHTML = '';
    const info = document.createElement('span');
    info.style.color = '#b8ae9f'; info.style.fontFamily = 'Segoe UI, system-ui, sans-serif'; info.style.fontSize='13px';
    info.textContent = 'Escolha um item:';
    ui.subactions.appendChild(info);
    Object.keys(G.save.inventory).forEach(k => {
      const count = G.save.inventory[k];
      if (count <= 0) return;
      const def = ITEM_DEFS[k];
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.textContent = def.name + ' x' + count;
      btn.title = def.desc;
      btn.addEventListener('click', () => {
        beginTargetSelect({ actorId: hero.id, kind:'item', item:def, name:def.name, cost:0, gainAp:0, target:def.target, heal:def.heal||0, apGainItem:def.ap||0, damage:def.damage||0, qte:false });
      });
      ui.subactions.appendChild(btn);
    });
    const cancel = document.createElement('button');
    cancel.className = 'btn small ghost'; cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', () => { setPhase('Turno de ' + hero.name, 'Escolha uma ação.'); G.battle.pending=null; G.battle.phase='PLAYER_TURN'; renderActions(); renderBattle(); });
    ui.subactions.appendChild(cancel);
  }

  function beginTargetSelect(pending) {
    const b = G.battle;
    b.pending = pending;
    b.phase = 'TARGET_SELECT';
    ui.actions.innerHTML = '';
    ui.subactions.innerHTML = '';
    const cancel = document.createElement('button');
    cancel.className = 'btn small ghost'; cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', () => { b.pending=null; b.phase='PLAYER_TURN'; beginPlayerTurn(); });
    ui.subactions.appendChild(cancel);

    if (pending.target === 'enemy') {
      const targets = livingEnemies();
      if (targets.length === 1) { selectTarget(targets[0].uid); return; }
      setPhase('Escolha o alvo', 'Clique em um inimigo.');
      renderBattle();
      return;
    } else {
      const targets = livingHeroes();
      if (targets.length === 1) { selectTarget(targets[0].id); return; }
      setPhase('Escolha o aliado', 'Clique em um aliado.');
      renderBattle();
      return;
    }
  }

  function selectTarget(targetId) {
    const b = G.battle;
    if (!b || b.phase !== 'TARGET_SELECT' || !b.pending) return;
    b.pending.targetId = targetId;
    executePendingAction();
  }

  function executePendingAction() {
    const b = G.battle;
    const p = b.pending;
    const hero = G.save.party.find(h => h.id === p.actorId);
    if (!hero) return beginPlayerTurn();

    // pay cost / consume item
    if (p.kind === 'skill') {
      if (hero.ap < p.cost) { log('AP insuficiente.', 'bad'); return beginPlayerTurn(); }
      hero.ap -= p.cost;
    }
    if (p.kind === 'item') {
      const invKey = p.item.id;
      if ((G.save.inventory[invKey]||0) <= 0) { log('Sem item.', 'bad'); return beginPlayerTurn(); }
      G.save.inventory[invKey] -= 1;
    }

    if (p.target === 'ally') {
      // resolve immediately
      const ally = G.save.party.find(h => h.id === p.targetId) || hero;
      if (p.heal) {
        const before = ally.hp; ally.hp = clamp(ally.hp + p.heal, 0, ally.maxHp);
        log(hero.name + ' usa ' + p.name + ' em ' + ally.name + ' (+' + (ally.hp-before) + ' HP).', 'good');
        setResult('+' + (ally.hp-before) + ' HP', 'good');
      }
      if (p.apGainItem) {
        ally.ap = clamp(ally.ap + p.apGainItem, 0, ally.maxAp);
        log(hero.name + ' usa ' + p.name + ' em ' + ally.name + ' (+' + p.apGainItem + ' AP).', 'good');
        setResult('+' + p.apGainItem + ' AP', 'good');
      }
      renderBattle();
      commitHeroActionDone();
      return;
    }

    // enemy target: item damage or attack/skill
    const enemy = b.enemies.find(e => e.uid === p.targetId) || livingEnemies()[0];
    if (!enemy) { commitHeroActionDone(); return; }
    p.resolvedTargetUid = enemy.uid;

    if (p.kind === 'item' && p.damage) {
      enemy.hp = clamp(enemy.hp - p.damage, 0, enemy.maxHp);
      log(hero.name + ' usa ' + p.name + ' em ' + enemy.name + ' (' + p.damage + ' dano).', 'good');
      setResult(p.damage + ' dano!', 'good');
      renderBattle();
      if (enemy.hp <= 0) { onEnemyDefeated(enemy); }
      commitHeroActionDone();
      return;
    }

    // Attack/skill with QTE
    b.phase = 'PLAYER_QTE';
    b.qte = { start: performance.now(), duration: 900 / b.speed, impactAt: CFG.qteImpactAt, resolved:false, heroId: hero.id, pending: p };
    showQteWindow();
    setPhase(hero.name + ' ataca!', 'Pressione SPACE na zona roxa para bônus.');
    ui.subactions.innerHTML = '';
    ui.actions.innerHTML = '';
    renderBattle();
  }

  function resolvePlayerAttack(boosted) {
    const b = G.battle;
    if (!b || !b.qte || b.qte.resolved) return;
    b.qte.resolved = true;
    const p = b.qte.pending;
    const hero = G.save.party.find(h => h.id === b.qte.heroId);
    const enemy = b.enemies.find(e => e.uid === p.resolvedTargetUid && e.hp > 0) || livingEnemies()[0];
    clearTiming();
    if (!hero || !enemy) { commitHeroActionDone(); return; }

    let base = Math.round((p.power || 1) * (14 + (hero.role==='Espadachim'?4:hero.role==='Duelista'?2:0)));
    let mult = boosted ? 1.5 : 1.0;
    if (enemy.status && enemy.status.marked) { mult *= 1.6; enemy.status.marked = 0; log(enemy.name + ' estava marcado (+dano).'); }
    if (enemy.break >= enemy.breakMax) { mult *= (p.breakBonus || 1.2); }
    if (p.magic && hero.role === 'Maga') base += 4;
    const dmg = Math.max(1, Math.round(base * mult));

    enemy.hp = clamp(enemy.hp - dmg, 0, enemy.maxHp);
    if (p.gainAp) hero.ap = clamp(hero.ap + p.gainAp, 0, hero.maxAp);
    const breakGain = boosted ? 16 : 8;
    enemy.break = clamp(enemy.break + breakGain, 0, enemy.breakMax);
    if (p.apply && p.apply.marked) { enemy.status.marked = p.apply.marked; log(enemy.name + ' foi marcado!'); }

    if (boosted) { setResult('PERFEITO! ' + dmg + ' dano!', 'great'); log(hero.name + ' usa ' + p.name + ' com QTE perfeito em ' + enemy.name + ' (' + dmg + ').', 'great'); }
    else { setResult(dmg + ' dano.', ''); log(hero.name + ' usa ' + p.name + ' em ' + enemy.name + ' (' + dmg + ').'); }

    renderBattle();
    if (enemy.hp <= 0) onEnemyDefeated(enemy);
    if (!livingEnemies().length) { victory(); return; }
    commitHeroActionDone();
  }

  function onEnemyDefeated(enemy) {
    log(enemy.name + ' foi derrotado!', 'great');
    G.battle.rewards.gold += (enemy.gold || 10);
    G.battle.rewards.xp += (enemy.xp || 10);
  }

  function commitHeroActionDone() {
    const b = G.battle;
    if (!b || b.phase === 'OVER') return;
    const hero = currentHero();
    if (hero) b.acted[hero.id] = true;
    b.pending = null;
    b.qte = null;
    b.phase = 'RESOLVE';
    clearTiming();
    renderBattle();
    setTimeout(() => {
      if (!G.battle || G.battle.phase === 'OVER') return;
      // if any hero left to act this round -> next hero, else enemy turn
      const next = nextLivingHeroIndex(0);
      if (next !== -1) { beginPlayerTurn(); }
      else { enemyPhaseStart(); }
    }, 550 / b.speed);
  }

  /* ---------- ENEMY TURN ---------- */
  function enemyPhaseStart() {
    const b = G.battle;
    if (!b || b.phase === 'OVER') return;
    const enemies = livingEnemies();
    const heroes = livingHeroes();
    if (!enemies.length) return victory();
    if (!heroes.length) return defeat();

    // build queue of enemy actions (skip stunned)
    b.enemyQueue = [];
    enemies.forEach(e => {
      if (e.stunned || e.break >= e.breakMax) {
        e.stunned = false; e.break = 0;
        log(e.name + ' está QUEBRADO e perde o turno!', 'great');
        return;
      }
      const move = pick(e.moves);
      const target = pick(heroes);
      b.enemyQueue.push({ enemyUid: e.uid, move: move, targetHeroId: target.id });
    });
    if (!b.enemyQueue.length) {
      renderBattle();
      setTimeout(beginPlayerTurn, 800 / b.speed);
      return;
    }
    b.phase = 'ENEMY_WINDUP';
    runNextEnemyAction();
  }

  function runNextEnemyAction() {
    const b = G.battle;
    if (!b || b.phase === 'OVER') return;
    if (!b.enemyQueue || !b.enemyQueue.length) { b.windup = null; renderBattle(); return setTimeout(beginPlayerTurn, 600 / b.speed); }
    const heroes = livingHeroes();
    if (!heroes.length) return defeat();

    const act = b.enemyQueue.shift();
    const enemy = b.enemies.find(e => e.uid === act.enemyUid && e.hp > 0);
    if (!enemy) return runNextEnemyAction();
    let target = G.save.party.find(h => h.id === act.targetHeroId && h.hp > 0);
    if (!target) target = pick(heroes);

    b.windup = {
      enemyUid: enemy.uid,
      targetHeroId: target.id,
      move: act.move,
      hitIndex: 0,
      hitsTotal: act.move.hits || 1,
      start: performance.now(),
      duration: (act.move.windup || CFG.baseWindup) / b.speed,
      impactAt: CFG.impactAt,
      resolved: false,
      parried: false,
      dodged: false,
      phase: 'windup' // windup -> impact
    };
    b.phase = 'ENEMY_WINDUP';
    setPhase(enemy.name + ' ataca!', act.move.tell + '  (SPACE Parry / SHIFT Esquiva) — alvo: ' + target.name);
    ui.activeHeroName.textContent = 'Defenda-se! Alvo: ' + target.name;
    showDefenseWindow();
    ui.actions.innerHTML = '';
    ui.subactions.innerHTML = '';
    log(enemy.name + ' usa ' + act.move.name + ' em ' + target.name + ' (' + b.windup.hitsTotal + ' hit).');
    renderBattle();
  }

  function resolveEnemyHit() {
    const b = G.battle;
    const w = b && b.windup;
    if (!b || !w || w.resolvedHit) return;
    w.resolvedHit = true;
    const enemy = b.enemies.find(e => e.uid === w.enemyUid);
    const target = G.save.party.find(h => h.id === w.targetHeroId && h.hp > 0) || livingHeroes()[0];
    const move = w.move;
    if (!target) { w.done = true; clearTiming(); return afterEnemyAction(); }

    const isLast = (w.hitIndex >= w.hitsTotal - 1);

    if (w.parried) {
      // parry negates this hit
      const counter = 8 + Math.floor((enemy ? enemy.atk : 10) * 0.3);
      if (enemy && enemy.hp > 0) {
        enemy.hp = clamp(enemy.hp - counter, 0, enemy.maxHp);
        enemy.break = clamp(enemy.break + 28, 0, enemy.breakMax);
      }
      target.ap = clamp(target.ap + 1, 0, target.maxAp);
      setResult('PARRY! Sem dano + contra-ataque ' + counter + '.', 'great');
      log('Parry! ' + target.name + ' anula o golpe, ganha +1 AP e contra-ataca (' + counter + ').', 'great');
      if (enemy && enemy.hp <= 0) onEnemyDefeated(enemy);
    } else if (w.dodged) {
      const chip = Math.max(1, Math.floor(move.damage * 0.35));
      target.hp = clamp(target.hp - chip, 0, target.maxHp);
      setResult('Esquiva! Dano reduzido: ' + chip + '.', 'good');
      log(target.name + ' esquiva, mas sofre ' + chip + ' de raspão.', 'good');
    } else {
      let dmg = move.damage;
      if (target.status && target.status.guard) dmg = Math.floor(dmg * 0.5);
      target.hp = clamp(target.hp - dmg, 0, target.maxHp);
      setResult('Acerto! ' + dmg + ' de dano.', 'bad');
      log(move.name + ' acerta ' + target.name + ' por ' + dmg + '.', 'bad');
    }

    w.hitIndex += 1;
    w.parried = false; w.dodged = false; w.resolvedHit = false;
    renderBattle();

    if (!livingEnemies().length) { victory(); return; }
    if (!livingHeroes().length) { defeat(); return; }

    if (w.hitIndex < w.hitsTotal) {
      // next hit in the combo: short gap then new window
      b.phase = 'ENEMY_WINDUP';
      w.start = performance.now() + 250 / b.speed;
      w.duration = Math.max(700, (move.windup || CFG.baseWindup) * 0.75) / b.speed;
      w.impactAt = CFG.impactAt;
      w.windowOpen = false;
      ui.combo.textContent = 'Golpe ' + (w.hitIndex + 1) + ' / ' + w.hitsTotal + ' — prepare-se!';
      setPhase(enemy ? enemy.name + ' continua!' : 'Ataque inimigo', 'Golpe ' + (w.hitIndex + 1) + ' de ' + w.hitsTotal + '. Parry ou Esquiva!');
      showDefenseWindow();
      // keep waiting in tick
      return;
    } else {
      // action done
      w.done = true;
      ui.combo.textContent = '';
      clearTiming();
      afterEnemyAction();
    }
  }

  function afterEnemyAction() {
    const b = G.battle;
    if (!b || b.phase === 'OVER') return;
    b.windup = null;
    renderBattle();
    if (!livingEnemies().length) return victory();
    if (!livingHeroes().length) return defeat();
    setTimeout(runNextEnemyAction, 700 / b.speed);
  }

  /* ---------- VICTORY / DEFEAT ---------- */
  function victory() {
    const b = G.battle; if (!b) return;
    b.phase = 'OVER';
    clearTiming();
    G.save.gold += b.rewards.gold;
    // heal a bit after battle
    G.save.party.forEach(p => { if (p.hp > 0) p.hp = clamp(p.hp + 8, 0, p.maxHp); p.ap = clamp(p.ap + 1, 0, p.maxAp); });
    G.save.cleared.push(b.nodeId);
    const nextIndex = Math.min(NODES.length, G.save.nodeIndex + 1);
    G.save.nodeIndex = nextIndex;
    persist();
    renderBattle();

    ui.resultEyebrow.textContent = 'Vitória';
    ui.resultTitle.textContent = 'Vitória';
    ui.resultBody.textContent = 'O inimigo caiu. A Expedição avança.';
    ui.resultRewards.innerHTML = 'Recompensas: <strong>+' + b.rewards.gold + ' ouro</strong> · +' + b.rewards.xp + ' XP (narrativo)';
    ui.btnResultContinue.style.display = (nextIndex < NODES.length) ? 'inline-block' : 'none';
    ui.btnResultRetry.style.display = 'none';
    ui.btnResultTitle.textContent = (nextIndex >= NODES.length) ? 'Voltar ao título' : 'Título';
    if (nextIndex >= NODES.length) {
      ui.resultTitle.textContent = 'A Pintora caiu';
      ui.resultBody.textContent = 'A Expedição sobreviveu. A Sombra foi dissipada — por enquanto. Obrigado por jogar este protótipo.';
      ui.btnResultTitle.textContent = 'Título';
      clearSave();
    }
    showScreen('result');
  }

  function defeat() {
    const b = G.battle; if (!b) return;
    b.phase = 'OVER';
    clearTiming();
    renderBattle();
    ui.resultEyebrow.textContent = 'Derrota';
    ui.resultTitle.textContent = 'Derrota';
    ui.resultBody.textContent = 'A Expedição caiu... mas a memória permanece. Tente novamente.';
    ui.resultRewards.innerHTML = 'Dica: Parry anula dano e dá contra-ataque; use Esquiva em combos longos.';
    ui.btnResultContinue.style.display = 'none';
    ui.btnResultRetry.style.display = 'inline-block';
    showScreen('result');
  }

  /* ---------- RENDER BATTLE ---------- */
  function renderBattle() {
    const b = G.battle; if (!b) return;
    ui.enemiesPanel.innerHTML = '';
    b.enemies.forEach(e => {
      const card = document.createElement('div');
      const targetable = b.phase === 'TARGET_SELECT' && b.pending && b.pending.target === 'enemy' && e.hp > 0;
      card.className = 'unit-card' + (e.hp <= 0 ? ' dead' : '') + (targetable ? ' targetable' : '');
      if (targetable) card.addEventListener('click', () => selectTarget(e.uid));
      const statusPills = [];
      if (e.status && e.status.marked) statusPills.push('<span class="pill bad">Marcado</span>');
      if (e.break >= e.breakMax && e.hp > 0) statusPills.push('<span class="pill bad">QUEBRÁVEL</span>');
      if (e.boss) statusPills.push('<span class="pill">Chefe</span>');
      card.innerHTML =
        '<div class="unit-top"><span class="unit-name">' + escapeHtml(e.name) + '</span><span class="unit-tag">' + (e.hp>0?'Inimigo':'Derrotado') + '</span></div>' +
        '<div class="bar"><div class="fill hp" style="width:' + pct(e.hp,e.maxHp) + '%"></div></div>' +
        '<div class="bar-label"><span>HP</span><span>' + Math.max(0,e.hp) + '/' + e.maxHp + '</span></div>' +
        '<div class="bar small"><div class="fill break" style="width:' + pct(e.break,e.breakMax) + '%"></div></div>' +
        '<div class="bar-label"><span>Quebra</span><span>' + e.break + '/' + e.breakMax + '</span></div>' +
        '<div class="buffs">' + statusPills.join('') + '</div>';
      ui.enemiesPanel.appendChild(card);
    });

    ui.heroesPanel.innerHTML = '';
    G.save.party.forEach((h, i) => {
      const card = document.createElement('div');
      const isActive = b.phase !== 'ENEMY_WINDUP' && b.phase !== 'OVER' && i === b.activeHeroIndex && h.hp > 0 && !b.acted[h.id];
      const targetable = b.phase === 'TARGET_SELECT' && b.pending && b.pending.target === 'ally' && h.hp > 0;
      card.className = 'unit-card' + (h.hp <= 0 ? ' dead' : '') + (isActive ? ' active-turn' : '') + (targetable ? ' targetable' : '');
      if (targetable) card.addEventListener('click', () => selectTarget(h.id));
      const pills = [];
      if (b.acted[h.id] && h.hp > 0 && b.phase === 'PLAYER_TURN') pills.push('<span class="pill">Agiu</span>');
      if (isActive) pills.push('<span class="pill good">Ativo</span>');
      card.innerHTML =
        '<div class="unit-top"><span class="unit-name">' + escapeHtml(h.name) + '</span><span class="unit-tag">' + escapeHtml(h.role) + '</span></div>' +
        '<div class="bar"><div class="fill hp player" style="width:' + pct(h.hp,h.maxHp) + '%"></div></div>' +
        '<div class="bar-label"><span>HP</span><span>' + Math.max(0,h.hp) + '/' + h.maxHp + '</span></div>' +
        '<div class="bar small"><div class="fill ap" style="width:' + pct(h.ap,h.maxAp) + '%"></div></div>' +
        '<div class="bar-label"><span>AP</span><span>' + h.ap + '/' + h.maxAp + '</span></div>' +
        '<div class="buffs">' + pills.join('') + '</div>';
      ui.heroesPanel.appendChild(card);
    });
  }

  function pct(cur, max) { return (clamp(cur,0,max) / max) * 100; }

  /* ---------- TIMING UI ---------- */
  function clearTiming() {
    ui.cursor.style.left = '0%';
    ui.zoneDodge.style.display = 'none';
    ui.zoneParry.style.display = 'none';
    ui.marker.style.display = 'none';
    ui.timingTitle.textContent = 'Janela de tempo';
    ui.timingHint.textContent = '';
    ui.combo.textContent = '';
  }

  function showQteWindow() {
    ui.timingTitle.textContent = 'QTE de Ataque';
    ui.timingHint.textContent = 'Pressione SPACE na zona roxa';
    const impact = CFG.qteImpactAt;
    const w = CFG.qteWindow;
    ui.zoneParry.style.display = 'none';
    ui.zoneDodge.style.display = 'block';
    ui.zoneDodge.className = 'zone qte';
    ui.zoneDodge.style.left = ((impact - w) * 100) + '%';
    ui.zoneDodge.style.width = (w * 2 * 100) + '%';
    ui.marker.style.display = 'block';
    ui.marker.style.left = (impact * 100) + '%';
  }

  function showDefenseWindow() {
    ui.timingTitle.textContent = 'Defesa!';
    ui.timingHint.textContent = 'SPACE = Parry (curto) · SHIFT = Esquiva (maior)';
    const impact = CFG.impactAt;
    const pw = CFG.parryWindow;
    const dw = CFG.dodgeWindow;
    ui.zoneParry.style.display = 'block';
    ui.zoneParry.className = 'zone parry';
    ui.zoneParry.style.left = ((impact - pw) * 100) + '%';
    ui.zoneParry.style.width = (pw * 2 * 100) + '%';
    ui.zoneDodge.style.display = 'block';
    ui.zoneDodge.className = 'zone dodge';
    ui.zoneDodge.style.left = ((impact - dw) * 100) + '%';
    ui.zoneDodge.style.width = (dw * 1.35 * 100) + '%';
    ui.marker.style.display = 'block';
    ui.marker.style.left = (impact * 100) + '%';
  }

  /* ---------- INPUT ---------- */
  function handleKey(e) {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    const b = G && G.battle;
    if (!b) return;

    if (b.phase === 'PLAYER_TURN') {
      if (key === '1') onAction('attack');
      if (key === '2') onAction('skill1');
      if (key === '3') onAction('skill2');
      if (key === '4') onAction('item');
      return;
    }

    if (b.phase === 'PLAYER_QTE' && b.qte && !b.qte.resolved) {
      if (key === ' ' || e.code === 'Space') {
        e.preventDefault();
        const now = performance.now();
        const t = (now - b.qte.start) / b.qte.duration;
        const impact = b.qte.impactAt;
        const w = CFG.qteWindow;
        const boosted = Math.abs(t - impact) <= w;
        resolvePlayerAttack(boosted);
      }
      return;
    }

    if (b.phase === 'ENEMY_WINDUP' && b.windup && !b.windup.done) {
      const w = b.windup;
      const now = performance.now();
      const t = (now - w.start) / w.duration;
      // ignore input before window is active
      if (t < 0) return;
      const impact = w.impactAt;
      if (key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (Math.abs(t - impact) <= CFG.parryWindow) {
          w.parried = true;
          resolveEnemyHit();
        } else {
          setResult('Parry falhou...', 'bad');
        }
      } else if (key === 'shift') {
        e.preventDefault();
        const dodgeStart = impact - CFG.dodgeWindow;
        const dodgeEnd = impact + (CFG.dodgeWindow * 0.35);
        if (t >= dodgeStart && t <= dodgeEnd) {
          w.dodged = true;
          resolveEnemyHit();
        } else {
          setResult('Esquiva falhou...', 'bad');
        }
      }
      return;
    }
  }

  function tick() {
    const b = G && G.battle;
    if (b) {
      const now = performance.now();
      if (b.phase === 'PLAYER_QTE' && b.qte && !b.qte.resolved) {
        const t = clamp((now - b.qte.start) / b.qte.duration, 0, 1);
        ui.cursor.style.left = (t * 100) + '%';
        if (t >= 1) resolvePlayerAttack(false);
      }
      if (b.phase === 'ENEMY_WINDUP' && b.windup && !b.windup.done) {
        const w = b.windup;
        const raw = (now - w.start) / w.duration;
        const t = clamp(raw, 0, 1);
        ui.cursor.style.left = (Math.max(0, raw) * 100) + '%';
        if (raw >= 1) {
          // missed window => take hit
          resolveEnemyHit();
        }
      }
    }
    raf = window.requestAnimationFrame(tick);
  }

  /* ---------- FLOW / SAVE ---------- */
  function newGame() {
    G = { save: defaultSave(), battle: null, node: null };
    persist();
    openMap('Uma nova Expedição começa. A monólito aguarda ao norte.');
  }
  function continueGame() {
    const save = loadSave();
    if (!save) { newGame(); return; }
    G = { save: save, battle: null, node: null };
    openMap('Bem-vindo de volta à Expedição.');
  }

  function bind() {
    ui.btnNew.addEventListener('click', newGame);
    ui.btnContinue.addEventListener('click', continueGame);
    ui.btnMapSave.addEventListener('click', () => { persist(); ui.mapLog.textContent = 'Jogo salvo.'; });
    ui.btnMapMenu.addEventListener('click', () => { persist(); showScreen('title'); refreshTitle(); });
    ui.btnBattleSpeed.addEventListener('click', () => {
      if (!G || !G.battle) return;
      G.battle.speed = G.battle.speed === 1 ? 1.5 : G.battle.speed === 1.5 ? 2 : 1;
      ui.btnBattleSpeed.textContent = 'Velocidade: ' + G.battle.speed + 'x';
    });
    ui.btnResultContinue.addEventListener('click', () => { if (G && G.save) openMap('A Expedição segue em frente.'); else showScreen('title'); });
    ui.btnResultRetry.addEventListener('click', () => { if (G && G.save) { // reload node
        const node = NODES.find(n => n.id === (G.battle ? G.battle.nodeId : NODES[G.save.nodeIndex]?.id)) || NODES[G.save.nodeIndex] || NODES[0];
        // restore party to reasonable state
        G.save.party.forEach(p => { if (p.hp <= 0) p.hp = Math.floor(p.maxHp * 0.5); p.ap = Math.max(p.ap, 2); });
        startBattle(node);
      } else newGame(); });
    ui.btnResultTitle.addEventListener('click', () => { showScreen('title'); refreshTitle(); });
    window.addEventListener('keydown', handleKey);
  }

  function refreshTitle() {
    const save = loadSave();
    ui.btnContinue.disabled = !save;
    ui.btnContinue.textContent = save ? 'Continuar (nó ' + (Math.min(save.nodeIndex+1, NODES.length)) + '/' + NODES.length + ')' : 'Continuar';
  }

  function init() {
    bind();
    refreshTitle();
    showScreen('title');
    raf = window.requestAnimationFrame(tick);
  }

  init();
})();
