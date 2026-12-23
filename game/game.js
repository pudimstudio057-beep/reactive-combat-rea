/* Reactive Combat prototype
 * State machine: PLAYER_TURN -> PLAYER_QTE (optional) -> ENEMY_WINDUP (reaction window) -> RESOLVE -> ...
 * No game assets. Original code.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  const ui = {
    enemyHp: $("enemy-hp"), enemyHpTxt: $("enemy-hp-txt"),
    enemyBreak: $("enemy-break"), enemyBreakTxt: $("enemy-break-txt"),
    enemyIntent: $("enemy-intent"), enemyName: $("enemy-name"),
    playerHp: $("player-hp"), playerHpTxt: $("player-hp-txt"),
    playerAp: $("player-ap"), playerApTxt: $("player-ap-txt"),
    playerStatus: $("player-status"),
    phase: $("phase"), prompt: $("prompt"), result: $("result"),
    track: $("timing-track"), cursor: $("cursor"), marker: $("marker-impact"),
    zoneDodge: $("zone-dodge"), zoneParry: $("zone-parry"),
    timingTitle: $("timing-title"), timingHint: $("timing-hint"),
    telegraph: $("telegraph"),
    log: $("log"),
    btnAttack: $("btn-attack"), btnSkill: $("btn-skill"), btnHeal: $("btn-heal"), btnReset: $("btn-reset"),
    actions: $("actions"),
  };

  const CFG = {
    playerMaxHp: 100,
    playerMaxAp: 6,
    enemyMaxHp: 120,
    breakMax: 100,
    basicDamage: 14,
    skillDamage: 30,
    skillCost: 2,
    healCost: 1,
    healAmount: 18,
    apOnBasic: 1,
    apOnParry: 1,
    breakOnParry: 34,
    breakOnCounter: 16,
    // Timing (ms). Cursor moves left->right over windupDuration.
    windupDuration: 1200,
    // Impact marker sits at impactAt (0..1). Windows are relative to impact.
    impactAt: 0.82,
    parryWindow: 0.075,   // +/- around impact
    dodgeWindow: 0.16,    // wider, centered slightly before impact
    qteWindow: 0.09,
    qteImpactAt: 0.78,
  };

  const ENEMY_MOVES = [
    { name: "Claw Swipe", damage: 16, windup: 1200, tell: "A quick swipe!" },
    { name: "Lunge", damage: 24, windup: 1500, tell: "It reels back..." },
    { name: "Heavy Slam", damage: 32, windup: 1800, tell: "A crushing blow!" },
  ];

  let S;
  let raf = null;

  function freshState() {
    return {
      phase: "PLAYER_TURN", // PLAYER_TURN | PLAYER_QTE | ENEMY_WINDUP | RESOLVE | OVER
      playerHp: CFG.playerMaxHp,
      playerAp: 3,
      enemyHp: CFG.enemyMaxHp,
      enemyBreak: 0,
      enemyStunned: false,
      turn: 1,
      pendingAction: null,
      qte: null,       // { start, duration, impactAt, resolved }
      windup: null,    // { start, duration, impactAt, move, resolved, dodged, parried }
      message: "",
    };
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function log(msg, cls) {
    const li = document.createElement("li");
    li.textContent = msg;
    if (cls) li.className = cls;
    ui.log.prepend(li);
  }

  function setResult(msg, cls) {
    ui.result.textContent = msg || "";
    ui.result.className = "result " + (cls || "");
  }

  function setPhase(label, prompt) {
    ui.phase.textContent = label;
    ui.prompt.textContent = prompt;
  }

  function pct(cur, max) { return (clamp(cur, 0, max) / max) * 100; }

  function render() {
    ui.enemyHp.style.width = pct(S.enemyHp, CFG.enemyMaxHp) + "%";
    ui.enemyHpTxt.textContent = `${Math.max(0, S.enemyHp)} / ${CFG.enemyMaxHp}`;
    ui.enemyBreak.style.width = pct(S.enemyBreak, CFG.breakMax) + "%";
    ui.enemyBreakTxt.textContent = `${S.enemyBreak} / ${CFG.breakMax}`;
    ui.playerHp.style.width = pct(S.playerHp, CFG.playerMaxHp) + "%";
    ui.playerHpTxt.textContent = `${Math.max(0, S.playerHp)} / ${CFG.playerMaxHp}`;
    ui.playerAp.style.width = pct(S.playerAp, CFG.playerMaxAp) + "%";
    ui.playerApTxt.textContent = `${S.playerAp} / ${CFG.playerMaxAp}`;

    const canAct = S.phase === "PLAYER_TURN" && S.playerHp > 0 && S.enemyHp > 0;
    ui.btnAttack.disabled = !canAct;
    ui.btnSkill.disabled = !canAct || S.playerAp < CFG.skillCost;
    ui.btnHeal.disabled = !canAct || S.playerAp < CFG.healCost;
  }

  function clearTiming() {
    ui.cursor.style.left = "0%";
    ui.zoneDodge.style.display = "none";
    ui.zoneParry.style.display = "none";
    ui.marker.style.display = "none";
    ui.timingTitle.textContent = "Timing window";
    ui.timingHint.textContent = "";
    ui.telegraph.classList.remove("active", "strike");
  }

  function showQteWindow() {
    ui.timingTitle.textContent = "Attack QTE";
    ui.timingHint.textContent = "Press SPACE in the purple zone";
    const impact = CFG.qteImpactAt;
    const w = CFG.qteWindow;
    ui.zoneParry.style.display = "none";
    ui.zoneDodge.style.display = "block";
    ui.zoneDodge.className = "zone qte";
    ui.zoneDodge.style.left = ((impact - w) * 100) + "%";
    ui.zoneDodge.style.width = (w * 2 * 100) + "%";
    ui.marker.style.display = "block";
    ui.marker.style.left = (impact * 100) + "%";
  }

  function showDefenseWindow() {
    ui.timingTitle.textContent = "Defend!";
    ui.timingHint.textContent = "SPACE = Parry (tight) · SHIFT = Dodge (wider)";
    const impact = CFG.impactAt;
    const pw = CFG.parryWindow;
    const dw = CFG.dodgeWindow;
    ui.zoneParry.style.display = "block";
    ui.zoneParry.className = "zone parry";
    ui.zoneParry.style.left = ((impact - pw) * 100) + "%";
    ui.zoneParry.style.width = (pw * 2 * 100) + "%";
    ui.zoneDodge.style.display = "block";
    ui.zoneDodge.className = "zone dodge";
    // Dodge window favors slightly early to on-time.
    ui.zoneDodge.style.left = ((impact - dw) * 100) + "%";
    ui.zoneDodge.style.width = (dw * 1.35 * 100) + "%";
    ui.marker.style.display = "block";
    ui.marker.style.left = (impact * 100) + "%";
  }

  function startPlayerAction(kind) {
    if (S.phase !== "PLAYER_TURN") return;
    S.pendingAction = kind;
    setResult("");
    if (kind === "attack") {
      S.phase = "PLAYER_QTE";
      S.qte = { start: performance.now(), duration: 900, impactAt: CFG.qteImpactAt, resolved: false };
      showQteWindow();
      setPhase("Your attack", "Time your strike for a damage boost.");
      ui.playerStatus.textContent = "Attacking";
      log("You prepare a basic attack.");
      return;
    }
    if (kind === "skill") {
      if (S.playerAp < CFG.skillCost) return;
      S.playerAp -= CFG.skillCost;
      S.phase = "PLAYER_QTE";
      S.qte = { start: performance.now(), duration: 900, impactAt: CFG.qteImpactAt, resolved: false, skill: true };
      showQteWindow();
      setPhase("Lunge", "Time it right to amplify the hit.");
      ui.playerStatus.textContent = "Skill";
      log(`You spend ${CFG.skillCost} AP on Lunge.`);
      render();
      return;
    }
    if (kind === "heal") {
      if (S.playerAp < CFG.healCost) return;
      S.playerAp -= CFG.healCost;
      const before = S.playerHp;
      S.playerHp = clamp(S.playerHp + CFG.healAmount, 0, CFG.playerMaxHp);
      const healed = S.playerHp - before;
      ui.playerStatus.textContent = "Recovered";
      setResult(`+${healed} HP`, "good");
      log(`You use Tonic and recover ${healed} HP.`, "good");
      render();
      endPlayerTurn();
    }
  }

  function resolvePlayerAttack(boosted) {
    if (!S.qte || S.qte.resolved) return;
    S.qte.resolved = true;
    const skill = !!S.qte.skill;
    const base = skill ? CFG.skillDamage : CFG.basicDamage;
    const mult = boosted ? 1.5 : 1.0;
    let dmg = Math.round(base * mult);
    // small break damage on hit
    S.enemyHp = clamp(S.enemyHp - dmg, 0, CFG.enemyMaxHp);
    if (!skill) S.playerAp = clamp(S.playerAp + CFG.apOnBasic, 0, CFG.playerMaxAp);
    S.enemyBreak = clamp(S.enemyBreak + (boosted ? 10 : 5), 0, CFG.breakMax);
    if (boosted) {
      setResult(skill ? `Perfect! ${dmg} damage!` : `Perfect! ${dmg} damage!`, "great");
      log(`${skill ? "Lunge" : "Attack"} connects with a perfect boost for ${dmg} damage.`, "great");
    } else {
      setResult(`${dmg} damage.`, "");
      log(`${skill ? "Lunge" : "Attack"} hits for ${dmg} damage.`);
    }
    render();
    if (S.enemyHp <= 0) return victory();
    endPlayerTurn();
  }

  function endPlayerTurn() {
    S.phase = "RESOLVE";
    clearTiming();
    window.setTimeout(enemyTurn, 700);
  }

  function pickEnemyMove() {
    // bias toward heavier move when player is low or at random
    const r = Math.random();
    if (r < 0.2) return ENEMY_MOVES[2];
    if (r < 0.55) return ENEMY_MOVES[1];
    return ENEMY_MOVES[0];
  }

  function enemyTurn() {
    if (S.playerHp <= 0 || S.enemyHp <= 0) return;
    if (S.enemyBreak >= CFG.breakMax || S.enemyStunned) {
      S.enemyBreak = 0;
      S.enemyStunned = false;
      ui.enemyIntent.textContent = "Broken!";
      setPhase("Enemy stunned", "It loses its balance. Free turn!");
      log("The enemy is BROKEN and misses its turn!", "great");
      render();
      window.setTimeout(beginPlayerTurn, 900);
      return;
    }

    const move = pickEnemyMove();
    S.windup = {
      start: performance.now(),
      duration: move.windup,
      impactAt: CFG.impactAt,
      move,
      resolved: false,
      dodged: false,
      parried: false,
    };
    S.phase = "ENEMY_WINDUP";
    ui.enemyIntent.textContent = move.name;
    ui.playerStatus.textContent = "Incoming!";
    setPhase("Enemy attack!", `${move.tell}  Parry (SPACE) or Dodge (SHIFT).`);
    setResult("", "");
    ui.telegraph.classList.add("active");
    showDefenseWindow();
    log(`Enemy uses ${move.name}. React!`);
  }

  function resolveEnemyAttack() {
    const w = S.windup;
    if (!w || w.resolved) return;
    w.resolved = true;
    ui.telegraph.classList.remove("active");
    ui.telegraph.classList.add("strike");
    const move = w.move;

    if (w.parried) {
      const counter = 10;
      S.enemyHp = clamp(S.enemyHp - counter, 0, CFG.enemyMaxHp);
      S.playerAp = clamp(S.playerAp + CFG.apOnParry, 0, CFG.playerMaxAp);
      S.enemyBreak = clamp(S.enemyBreak + CFG.breakOnParry + CFG.breakOnCounter, 0, CFG.breakMax);
      ui.playerStatus.textContent = "Parried!";
      setResult(`PARRY! No damage + counter ${counter}.`, "great");
      log(`Parry! You negate ${move.name}, gain +${CFG.apOnParry} AP, and counter for ${counter}.`, "great");
    } else if (w.dodged) {
      const chip = Math.floor(move.damage * 0.35);
      S.playerHp = clamp(S.playerHp - chip, 0, CFG.playerMaxHp);
      ui.playerStatus.textContent = "Dodged";
      setResult(`Dodged. Grazed for ${chip}.`, "good");
      log(`Dodge! You avoid the worst of ${move.name} (grazed ${chip}).`, "good");
    } else {
      S.playerHp = clamp(S.playerHp - move.damage, 0, CFG.playerMaxHp);
      ui.playerStatus.textContent = "Hit";
      setResult(`Hit for ${move.damage} damage.`, "bad");
      log(`${move.name} hits you for ${move.damage} damage.`, "bad");
    }

    render();
    clearTiming();

    if (S.enemyHp <= 0) return victory();
    if (S.playerHp <= 0) return defeat();
    window.setTimeout(beginPlayerTurn, 900);
  }

  function beginPlayerTurn() {
    if (S.playerHp <= 0 || S.enemyHp <= 0) return;
    S.phase = "PLAYER_TURN";
    S.pendingAction = null;
    S.qte = null;
    S.windup = null;
    S.turn += 1;
    ui.enemyIntent.textContent = "Watching...";
    ui.playerStatus.textContent = "Ready";
    setPhase("Your turn", "Choose an action. Parry/dodge when the enemy strikes.");
    setResult("", "");
    clearTiming();
    render();
  }

  function victory() {
    S.phase = "OVER";
    ui.enemyIntent.textContent = "Defeated";
    setPhase("Victory", "The wraith fades. Restart to fight again.");
    setResult("You won!", "great");
    log("Victory. The enemy is defeated.", "great");
    clearTiming();
    render();
  }

  function defeat() {
    S.phase = "OVER";
    ui.playerStatus.textContent = "Down";
    setPhase("Defeated", "Your party falls. Restart to try again.");
    setResult("You were defeated.", "bad");
    log("Defeat. You fell in battle.", "bad");
    clearTiming();
    render();
  }

  function handleKey(e) {
    if (e.repeat) return;
    const key = e.key.toLowerCase();

    if (S.phase === "PLAYER_TURN") {
      if (key === "1") startPlayerAction("attack");
      if (key === "2") startPlayerAction("skill");
      if (key === "3") startPlayerAction("heal");
      return;
    }

    if (S.phase === "PLAYER_QTE" && S.qte && !S.qte.resolved) {
      if (key === " " || e.code === "Space") {
        e.preventDefault();
        const t = (performance.now() - S.qte.start) / S.qte.duration;
        const impact = S.qte.impactAt;
        const w = CFG.qteWindow;
        const boosted = Math.abs(t - impact) <= w;
        resolvePlayerAttack(boosted);
      }
      return;
    }

    if (S.phase === "ENEMY_WINDUP" && S.windup && !S.windup.resolved) {
      const t = (performance.now() - S.windup.start) / S.windup.duration;
      const impact = S.windup.impactAt;
      if (key === " " || e.code === "Space") {
        e.preventDefault();
        // parry: tight window around impact
        if (Math.abs(t - impact) <= CFG.parryWindow) {
          S.windup.parried = true;
          S.windup.resolved = true;
          resolveEnemyAttack();
        } else {
          // mistimed parry = no effect (you can still dodge if early, but we keep it simple)
          setResult("Parry miss...", "bad");
          ui.playerStatus.textContent = "Off timing";
        }
      } else if (key === "shift") {
        e.preventDefault();
        const dodgeStart = impact - CFG.dodgeWindow;
        const dodgeEnd = impact + (CFG.dodgeWindow * 0.35);
        if (t >= dodgeStart && t <= dodgeEnd) {
          S.windup.dodged = true;
          S.windup.resolved = true;
          resolveEnemyAttack();
        } else {
          setResult("Dodge miss...", "bad");
          ui.playerStatus.textContent = "Off timing";
        }
      }
    }
  }

  function tick() {
    const now = performance.now();

    if (S.phase === "PLAYER_QTE" && S.qte && !S.qte.resolved) {
      const t = clamp((now - S.qte.start) / S.qte.duration, 0, 1);
      ui.cursor.style.left = (t * 100) + "%";
      if (t >= 1) resolvePlayerAttack(false);
    }

    if (S.phase === "ENEMY_WINDUP" && S.windup && !S.windup.resolved) {
      const t = clamp((now - S.windup.start) / S.windup.duration, 0, 1);
      ui.cursor.style.left = (t * 100) + "%";
      // Telegraph intensifies near impact
      if (t > 0.65) ui.telegraph.classList.add("active");
      if (t >= 1) resolveEnemyAttack();
    }

    raf = window.requestAnimationFrame(tick);
  }

  function bind() {
    ui.btnAttack.addEventListener("click", () => startPlayerAction("attack"));
    ui.btnSkill.addEventListener("click", () => startPlayerAction("skill"));
    ui.btnHeal.addEventListener("click", () => startPlayerAction("heal"));
    ui.btnReset.addEventListener("click", reset);
    window.addEventListener("keydown", handleKey);
  }

  function reset() {
    S = freshState();
    ui.log.innerHTML = "";
    setResult("", "");
    clearTiming();
    ui.enemyIntent.textContent = "Watching...";
    ui.playerStatus.textContent = "Ready";
    setPhase("Your turn", "Choose an action. Parry/dodge when the enemy strikes.");
    log("Battle started. A Wraith approaches.");
    log("Tip: Parry is risky but rewards AP and a counter.");
    render();
  }

  bind();
  reset();
  raf = window.requestAnimationFrame(tick);
})();
