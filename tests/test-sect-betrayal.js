const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function player() {
    const ctx = createContext();
    ctx.run(`game.reset(); game.selectSpiritualRoot('common');
        Object.assign(game,{realmIndex:6,years:200,birthYear:0,daoLevel:8});
        game.milestones.push('win_combat','ten_breakthroughs');game.prestige.totalRebirths=2;
        game.joinSect('jade_purity')`);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    const copy=createContext(ctx.saved());
    copy.run('applyLoadedState(loadGame())');
    return copy;
}

test('Первую секту нельзя вернуть, вторую нельзя покинуть. Ограничения живут до перерождения',()=>{
    let ctx=player(), g=ctx.run('game');
    assert.ok(g.hasSectAlternative());
    assert.ok(g.canLeaveSect() && g.leaveSect());
    ctx=reload(ctx);
    g=ctx.run('game');
    assert.equal(g.flags.betrayedSect,true);
    assert.ok(g.isBetrayedSect('jade_purity'));
    assert.equal(g.daoLevel,0);
    assert.equal(g.prestige.daoLevels.jade_purity,8);
    assert.ok(g.prestige.unlockedFormations.includes('qiPillar'));
    assert.ok(!g.meetsSectRequirements('jade_purity') && !g.joinSect('jade_purity'));
    assert.ok(g.joinSect('crimson_flame'));
    assert.equal(ctx.run('loadGame().sect.id'),'crimson_flame');
    assert.equal(g.sectMissionTimer,5);
    g.daoLevel=5;
    ctx=reload(ctx);
    g=ctx.run('game');
    assert.ok(!g.canLeaveSect() && !g.leaveSect());
    assert.equal(g.sect.id,'crimson_flame');
    assert.equal(g.daoLevel,5);
    assert.ok(!g.joinSect('moon_lake'));
    assert.ok(g.rebirth('peasant'));
    assert.ok(!g.flags.betrayedSect && !g.flags.betrayedSectId);
    g.realmIndex=4;
    assert.ok(g.joinSect('jade_purity'));
    assert.ok(g.canLeaveSect());
});

test('Отказ в выходе не ставит флаг, импорт не позволяет подменить название преданной секты',()=>{
    const ctx=player(),g=ctx.run('game');
    g.realmIndex=1;
    assert.ok(!g.canLeaveSect() && !g.leaveSect());
    assert.ok(!g.flags.betrayedSect);
    g.realmIndex=6;
    for (const block of ['gameOver','pendingRebirth']) {
        const before=g[block];
        g[block]=true;
        assert.ok(!g.leaveSect());
        assert.ok(!g.flags.betrayedSect);
        g[block]=before;
    }
    g.flags.abyssDemonChoice='pending';
    assert.ok(!g.leaveSect());
    assert.ok(!g.flags.betrayedSect);
    delete g.flags.abyssDemonChoice;
    const save=ctx.run('saveGame();loadGame()');
    for (const bad of [{betrayedSect:true}, {betrayedSectId:'moon_lake'}, {leftSectYear:100},
        {betrayedSect:true,betrayedSectId:'jade_purity',leftSectYear:100},
        {betrayedSect:true,betrayedSectId:'invalid',leftSectYear:100}]) {
        const data = {...save, flags:{...save.flags,...bad}};
        assert.throws(()=>ctx.run('_validateImportedSave('+JSON.stringify(data)+')'),/betrayedSect/);
    }
});
