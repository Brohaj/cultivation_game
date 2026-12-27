// Четыре накопительных свойства в отдельной симуляции. При откате IV
// удерживает царство и предел жизни. Потери Дао и характеристик остаются исходными.
const assert = require('node:assert/strict');
function addSpring(g, rank, observe = () => {}) {
  const age = g.maxAge,
    dao = g.getDaoSpeedMultiplier,
    setback = g.getDemonSetback,
    attempt = g.breakthrough;
  let protectedRealm = -1,
    highest = 0,
    previousBirth = -1;
  function level(hero) {
    return hero.prestige.lastBody === 'peasant' ? rank() : 0;
  }
  g.maxAge = function (b = this.getTechBonus('lifespan') + this.getArtifactBonus('lifespan') * 0.01) {
    const l = level(this);
    if (l >= 1) b += 0.25;
    if (
      l >= 4 &&
      this.prestige.totalRebirths === previousBirth &&
      this.realmIndex === protectedRealm &&
      this.subLevel < highest
    ) {
      const h = Object.create(this);
      h.subLevel = highest;
      return age.call(h, b);
    }
    return age.call(this, b);
  };
  g.getDaoSpeedMultiplier = function () {
    return dao.call(this) + (level(this) >= 3 ? 0.2 : 0);
  };
  g.getDemonSetback = function () {
    const base = setback.call(this);
    if (level(this) < 4) return base;
    const out = { ...base, lost: 0, realmIndex: this.realmIndex, maxAge: this.maxAge() };

    return out;
  };
  g.breakthrough = function (...args) {
    const hero = this,
      l = level(hero),
      a = {
        at: hero.realmIndex + '.' + hero.subLevel,
        realm: hero.realmIndex,
        sub: hero.subLevel,
        age: hero.characterAge(),
        dao: hero.daoLevel,
        ward: hero.formations.wardCircle || 0,
        sect: hero.sect?.id,
        level: l,
        qi: hero.qi,
        progress: hero.daoProgress,
        limit: hero.maxAge(),
        year: hero.years,
      };
    const prev = hero.flags.demonFailsafeUsed;
    const res = attempt.apply(hero, args);
    a.result = res.result;
    a.blockedFirst = !prev && !!hero.flags.demonFailsafeUsed;
    if (l === 4 && res.result === 'demon') {
      assert.equal(hero.realmIndex, a.realm);
      assert.equal(hero.subLevel, 1);
      assert.equal(hero.qi, 0);
      if (previousBirth !== hero.prestige.totalRebirths || protectedRealm !== a.realm) highest = 0;
      previousBirth = hero.prestige.totalRebirths;
      protectedRealm = a.realm;
      highest = Math.max(a.sub, highest);
      assert.equal(hero.maxAge(), a.limit);
    }
    if (['fail', 'abyssChoice'].includes(res.result) && l >= 2) {
      const lost = Math.max(0, a.qi - hero.qi);
      a.refund = Math.floor(lost / 4);
      hero.qi += a.refund;
      assert.ok(hero.qi <= a.qi);
    }
    if (l >= 3 && ['fail', 'demon', 'abyssChoice'].includes(res.result) && a.dao === hero.daoLevel) {
      const delta = Math.max(0, a.progress - hero.daoProgress);
      a.recovered = delta / 2;
      hero.daoProgress += a.recovered;
      assert.ok(hero.daoProgress <= a.progress + 0.00001);
    }
    a.after = hero.realmIndex + '.' + hero.subLevel;
    a.aged = hero.maxAge();
    a.daoLost = a.dao - hero.daoLevel;
    observe(a);
    return res;
  };
}
module.exports = addSpring;
