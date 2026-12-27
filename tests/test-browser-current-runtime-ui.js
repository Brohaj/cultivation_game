const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Текущий index.html: новый интерфейс использует сохранение и runtime 0.7.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
    const root=path.resolve(PROJECT_ROOT);
    const server=http.createServer((req,res)=>{
        let file;
        try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}
        catch{res.writeHead(400);res.end();return;}
        if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
        fs.readFile(file,(error,data)=>{
            if(error){res.writeHead(404);res.end();return;}
            const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
            res.writeHead(200,{'Content-Type':(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8'});res.end(data);
        });
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    let browser;
    try{
        browser=await chromium.launch({headless:true});
        const errors=[];
        const page=await browser.newPage({viewport:{width:1500,height:900}});
        page.on('pageerror',error=>errors.push(error.message));
        const time=new Date('2026-01-01T00:00:00Z');
        await page.clock.install({time});await page.clock.pauseAt(time);
        const url='http://127.0.0.1:'+server.address().port+'/index.html';
        await page.goto(url);let passed=0;
        async function check(name,fn){await fn();passed++;console.log('PASS '+name);}
        async function visibleModifier(label,value,topic){
            const link=page.locator('#v2-floating-tooltip a.modifier-row').filter({hasText:label});
            assert.equal(await link.isVisible(),true,label);
            assert.ok((await link.innerText()).includes(value),label+' '+value);
            assert.ok((await link.getAttribute('href')).endsWith('#'+topic),label+' → '+topic);
        }
        async function fresh(){await page.evaluate(()=>{
            document.activeElement?.blur();
            game.reset();document.querySelectorAll('.modal-overlay.active').forEach(el=>el.classList.remove('active'));
            game.selectSpiritualRoot('common');game.learnTechnique('basic_breathing');
            game.realmIndex=3;game.subLevel=1;game.years=100;game.birthYear=0;
            game.strength=40;game.spirit=40;game.luck=40;game.stones=1000;Math.random=()=>0;
            game.joinSect('jade_purity');updateUI();
        });await page.clock.runFor(1);}
        await check('Сейв игрока: пауза, таймер смерти и reload используют runtime 0.7',async()=>{
            const fixture=JSON.parse(fs.readFileSync(path.join(root,'test-fixtures/player-report-v14.json'),'utf8'));
            await page.evaluate(save=>{importSave(JSON.stringify(save));game._showDeathTimer=true;updateUI();},fixture);
            await page.clock.runFor(1200);await page.locator('#btn-pause').click();
            const before=await page.evaluate(()=>({years:game.years,dao:game.daoProgress,xp:JSON.stringify(game.activityXP),
                death:document.getElementById('death-timer').textContent}));
            await page.clock.runFor(20000);await page.evaluate(()=>updateUI());
            assert.deepEqual(await page.evaluate(()=>({years:game.years,dao:game.daoProgress,xp:JSON.stringify(game.activityXP),
                death:document.getElementById('death-timer').textContent})),before);
            await page.evaluate(()=>saveGame());await page.reload();
            assert.equal(await page.evaluate(()=>game._paused),true);
            assert.match(await page.locator('#btn-pause').textContent(),/Продолжить/);
            assert.equal(await page.evaluate(()=>game.yearTimer),null);
        });
        await check('Количество пилюль сохраняется, а закрытая жизнь отключает действия',async()=>{
            await fresh();await page.evaluate(()=>{game.pills=30;game.qi=0;updateUI();});
            await page.locator('#v2-pill-amount').selectOption('10');
            await page.clock.runFor(1);
            await page.evaluate(()=>updateTickUI());assert.equal(await page.locator('#v2-pill-amount').inputValue(),'10');
            await page.locator('.pill-row').first().getByRole('button',{name:'Принять',exact:true}).click();
            await page.clock.runFor(1);
            assert.equal(await page.evaluate(()=>game.pills),20);
            await page.evaluate(()=>{game.beginRebirth(false);updateUI();});
            assert.equal(await page.locator('.pill-row button:enabled').count(),0);
            assert.equal(await page.locator('#btn-pause').isDisabled(),true);
            assert.equal(await page.locator('#btn-breakthrough').isDisabled(),true);
            assert.equal(await page.locator('#v2-breakthrough-risk').isVisible(),false);
        });
        await check('Отшельник видит потерю лет и может отменить опасное вознесение',async()=>{
            await fresh();
            await page.evaluate(()=>{
                game.prestige.lastBody='dao_hermit';game.prestige.bodyAscensions.dao_hermit=3;
                game.realmIndex=7;game.subLevel=2;game.years=9000;game.birthYear=0;game.daoEssence=160;
                game.unequipTechnique('basic_breathing');
                game.learnTechnique('wood_rejuvenation');game.techLevels.wood_rejuvenation=10;
                switchTab('techniques');updateUI();
            });
            const card=page.locator('#tech-card-wood_rejuvenation');
            assert.match(await card.innerText(),/10911 → 7931/);
            let warning='';
            page.once('dialog',async dialog=>{warning=dialog.message();await dialog.dismiss();});
            await card.locator('.btn-ascend').click();await page.clock.runFor(1);
            assert.match(warning,/9000.*10911.*7931/);
            assert.equal(await page.evaluate(()=>game.daoEssence),160);
            await page.locator('#btn-auto-ascend').click();await page.clock.runFor(1);
            assert.equal(await page.evaluate(()=>game._autoAscendEnabled),false);
            await page.reload();
            assert.equal(await page.evaluate(()=>game._autoAscendEnabled),false);
            await page.evaluate(()=>switchTab('cultivation'));
        });
        await check('Метки походов, пути секты, наград и Круга следуют текущим условиям',async()=>{
            await fresh();
            await page.evaluate(()=>{
                game.selectedFormations=['breakthroughAltar','wardCircle'];
                game.formations.breakthroughAltar=2;game.formations.wardCircle=1;
                game.daoLevel=3;switchTab('cultivation');updateUI();
            });
            const altar=page.locator('[data-formation-card="breakthroughAltar"]');
            assert.match(await altar.locator('.v2-formation-bonus').innerText(),/\+0,8% к шансу прорыва/);
            assert.match(await altar.locator('.v2-formation-bonus').getAttribute('title'),/\+0,4%/);
            assert.match(await altar.locator('button').getAttribute('title'),/\+1,2%/);
            const chanceTip=page.locator('#tip-bt-chance');
            assert.match(await chanceTip.textContent(),/Формации: \+0,8%/);
            const formations=await chanceTip.evaluate(el=>tipRowsFor(el).find(r=>r.label==='Формации'));
            assert.ok(formations.children.some(r=>r.label.includes('Алтарь Прорыва') && r.value==='+0,8%'));
            assert.match(await page.locator('[data-formation-card="wardCircle"]').innerText(),/−1,25% к шансу/);
            const stone=page.locator('.v2-stones .stat-label [aria-hidden="true"]');
            assert.equal(await stone.innerText(),'◇');
            assert.equal(await altar.locator('.v2-formation-stone-icon').innerText(),await stone.innerText());
            await page.evaluate(()=>{game.realmIndex=2;updateUI();});
            assert.equal(await page.locator('.activity-sect-path').count(),0);
            await page.evaluate(()=>{game.realmIndex=3;game.spiritualPills=1;game.stones=0;updateUI();});
            assert.ok(await page.locator('.activity-sect-path').count()>0);
            assert.equal(await page.locator('#expedition-badge').isVisible(),false);
            await page.evaluate(()=>{
                game.daoLevel=game.getDaoLevelCap();game.daoProgress=game.daoNeeded()-1;
                game.qi=game.qiNeeded();game.flags._pillBreakthroughBonus=.25;
                game.selectedFormations=['wardCircle'];game.formations.wardCircle=2;updateUI();
            });
            assert.equal(await page.locator('.activity-sect-path').count(),0);
            assert.equal(await page.locator('.btn-pill.pill-t3').isDisabled(),true);
            assert.match(await page.locator('[data-formation-card="wardCircle"]').innerText(),/Запас защиты/);
            await page.evaluate(()=>{game.stones=100;switchTab('expeditions');updateUI();});
            const forest=page.locator('.expedition-card[data-location="spirit_forest"]');
            assert.match(await forest.innerText(),/Дао на пределе/);
            assert.match(await forest.locator('.v2-resource-qi').innerText(),/^До .+ ци$/);
            assert.equal(await forest.locator('.expedition-danger').innerText(),'Безопасно');
            await page.evaluate(()=>{game.sect=null;game.realmIndex=0;game.expeditionCompletions.spirit_forest=10;
                game.syncEarnedDepths();updateUI();});
            assert.equal(await page.locator('#expedition-badge').isVisible(),true);
            await forest.getByRole('button',{name:/испытание доступно/}).click();await page.clock.runFor(1);
            assert.equal(await page.locator('#tab-adventures').isVisible(),true);
            assert.equal(await page.evaluate(()=>document.activeElement.id),'adventure-card-ascend_spirit_forest');
            await page.evaluate(()=>{game.startExpedition('spirit_forest');switchTab('cultivation');updateUI();});
            assert.match(await page.locator('#activity-info-meditation').innerText(),/приостановлена/i);
            assert.equal(await page.locator('#expedition-badge').isVisible(),false);
        });
        await check('Звезда тела и множители ци отображаются без устаревшего дублирования',async()=>{
            await fresh();
            await page.evaluate(()=>{
                game.prestige.lastBody='wandering_warrior';
                game.prestige.bodyAscensions.wandering_warrior=3;
                game.prestige.karmaUpgrades.enlightenment=5;
                updateUI();
            });
            assert.match(await page.locator('#body-name').textContent(),/Бессмертный Странник ★3/);
            const bodyTip=await page.locator('#tip-body').textContent();
            assert.match(bodyTip,/25% меньше успешных походов/);
            assert.match(bodyTip,/Пространственное Кольцо: 30 артефактов/);
            assert.match(bodyTip,/лучший из 4 бросков/);
            assert.equal(await page.evaluate(()=>game.getQiUpgradeMultiplier()),1.35);
            const qiTip=await page.locator('#tip-qi-rate').textContent();
            assert.equal(qiTip.match(/Течение ци: \+35%/g)?.length,1);
            assert.doesNotMatch(qiTip,/накопление ци: ×/i);
            assert.doesNotMatch(qiTip,/Усиление медитации/);
            assert.doesNotMatch(await page.locator('#tip-spirit').textContent(),/Усиление медитации/);
            assert.equal(await page.locator('#perfection-row').count(),0);
        });
        await check('Подсказка демона видна при нулевом риске и объясняет порог с клавиатуры',async()=>{
            await fresh();
            await page.evaluate(()=>{game.realmIndex=3;game.subLevel=1;game.daoLevel=0;game.luck=100;updateUI();});
            const badge=page.locator('#demon-chance');
            assert.equal(await badge.isVisible(),true);
            assert.match(await badge.innerText(),/Внутренний демон: 0% при провале/);
            await badge.focus();
            assert.match(await badge.getAttribute('aria-describedby'),/v2-floating-tooltip/);
            const tip=page.locator('#v2-floating-tooltip');
            assert.equal(await tip.isVisible(),true);
            await visibleModifier('Порог встречи','65%','demon/threshold');
            assert.doesNotMatch(await tip.innerText(),/Базовый риск|при провале|Итог/);
            assert.equal(await tip.locator('a[href$="#demon/risk"]').count(),0);
            await page.locator('#v2-breakthrough-risk').focus();
            await visibleModifier('Первая встреча','Защита готова','demon/fall');
        });
        await check('Подсказка показывает реальный риск после пилюли, давление Дао и потери',async()=>{
            await fresh();
            const expected=await page.evaluate(()=>{
                game.realmIndex=5;game.subLevel=1;game.daoLevel=9;game.luck=1;
                game.flags._pillBreakthroughBonus=0.25;
                game.flags.demonFailsafeUsed=true;
                game.selectedFormations=['wardCircle'];game.formations.wardCircle=2;
                updateUI();
                return {risk:game.getEffectiveDemonChance(),success:game.getBreakthroughChance(),
                    successWithoutPill:game.getBreakthroughChance(false)};
            });
            assert.ok(expected.risk>0);
            assert.ok(expected.success>expected.successWithoutPill);
            const shown=Math.round(expected.risk*1000)/10;
            assert.match(await page.locator('#demon-chance').innerText(),new RegExp(`Внутренний демон: ${shown.toLocaleString('ru-RU')}% при провале`));
            await page.locator('#demon-chance').focus();
            assert.equal(await page.locator('#v2-floating-tooltip').isVisible(),true);
            const pct=value=>(Math.round(value*1000)/10).toLocaleString('ru-RU')+'%';
            await visibleModifier('Формации','−2,5%','formations/schools');
            assert.doesNotMatch(await page.locator('#v2-floating-tooltip').innerText(),/Итог|За всю попытку|Павильон знаний/i);
            const rows=await page.locator('#tip-demon').evaluate(el=>tipRowsFor(el));
            assert.deepEqual(rows.map(r=>r.label),['Базовый риск','Формации']);
            await page.locator('#v2-breakthrough-risk').focus();
            await visibleModifier('Первая встреча','Защита исчерпана','demon/fall');
            await visibleModifier('Откат с демоном','−1 ступень','demon/fall');
            const outcome=await page.locator('#tip-failure').evaluate(el=>tipRowsFor(el));
            const encounter=outcome.find(r=>r.label==='Первая встреча').children.find(r=>r.topic==='demon/risk');
            assert.equal(encounter.value,pct((1-expected.success)*expected.risk));
            const base=rows.find(r=>r.label==='Базовый риск');
            const threshold=base.children.find(r=>r.label==='Порог встречи');
            assert.equal(threshold.value,'70%');
            assert.equal(threshold.children.find(r=>r.label==='Дао · ур. 9').value,'+5%');
            assert.equal(base.children.find(r=>r.label==='Шанс без разовых прибавок').value,pct(expected.successWithoutPill));
            const losses=outcome.find(r=>r.label==='Откат с демоном').children;
            assert.equal(losses.find(r=>r.label==='Сила').value,'−2');
            assert.equal(losses.find(r=>r.label==='Дух').value,'−2');
            assert.equal(losses.find(r=>r.label==='Удача'),undefined);
        });
        await check('Ученики обновляют XP на тике, расписание доступно в текущем интерфейсе',async()=>{
            await fresh();await page.evaluate(()=>{
                game.sect.contribution=getSectRanks(game.sect.id)[1].contribution;
                game._syncSectRank();game.hireDisciple(game.getDiscipleCandidates()[0].id);
                game.prestige.karmaUpgrades.practiceSchedule=1;switchTab('sect');updateUI();
            });
            const before=await page.locator('.disciple-level-xp').first().textContent();
            await page.evaluate(()=>{for(let i=0;i<5;i++)game.tick();});
            assert.notEqual(await page.locator('.disciple-level-xp').first().textContent(),before);
            await page.evaluate(()=>{game.setPracticePlan('strength',game.strength+2);game.qi=game.qiNeeded();game.tick();});
            assert.equal(await page.locator('.activity-row.active').getAttribute('data-activity'),'dao',
                'Автосмена на тике обновляет видимую подсветку, а не только aria-pressed');
            await page.evaluate(()=>switchTab('formations'));
            assert.equal(await page.locator('#tab-cultivation').evaluate(el=>el.classList.contains('active')),true);
            assert.equal(await page.locator('#practice-plan-panel').isVisible(),true);
        });

        const logs=await browser.newPage({viewport:{width:1500,height:900}});
        logs.on('pageerror',error=>errors.push(error.message));await logs.goto(url);
        await logs.evaluate(()=>{game.stop();document.querySelectorAll('.modal-overlay.active').forEach(el=>el.classList.remove('active'));});
        async function settled(){await logs.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
        async function gap(){return logs.locator('#event-log').evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop);}
        await check('Хроники следуют последней записи при resize без нового события',async()=>{
            await logs.evaluate(()=>{for(let i=0;i<80;i++)addLog(('Длинная запись хроники. ').repeat(12)+i,i%2?'danger':'system');});
            await settled();assert.ok(await gap()<=2);
            await logs.setViewportSize({width:800,height:900});await settled();assert.ok(await gap()<=2);
        });
        await check('Чтение старой истории не прерывается; кнопка свежих событий возвращает вниз',async()=>{
            await logs.locator('#event-log').evaluate(el=>{el.scrollTop=0;});await settled();
            await logs.evaluate(()=>addLog('Новое важное событие при чтении истории','danger'));await settled();
            assert.equal(await logs.locator('#event-log').evaluate(el=>el.scrollTop),0);
            assert.equal(await logs.locator('#v2-log-latest').isVisible(),true);
            await logs.setViewportSize({width:1500,height:900});await settled();
            assert.equal(await logs.locator('#event-log').evaluate(el=>el.scrollTop),0);
            await logs.locator('#v2-log-latest').click();await settled();
            assert.ok(await gap()<=2);assert.equal(await logs.locator('#v2-log-latest').isVisible(),false);
        });
        await check('Фильтр учитывает только видимые новые записи и сохраняет автопрокрутку',async()=>{
            await logs.locator('[data-log-filter="important"]').click();await settled();
            await logs.evaluate(()=>addLog('Обычная скрытая запись','system'));await settled();
            assert.equal(await logs.locator('#event-log').evaluate(el=>el.lastElementChild.hidden),true);
            assert.ok(await gap()<=2);
            await logs.locator('#event-log').evaluate(el=>{el.scrollTop=0;});await settled();
            await logs.evaluate(()=>addLog('Ещё одна скрытая запись','system'));await settled();
            assert.equal(await logs.locator('#v2-log-latest').isVisible(),false);
            await logs.evaluate(()=>addLog('Важная новая запись','danger'));await settled();
            assert.equal(await logs.locator('#v2-log-latest').isVisible(),true);
            await logs.locator('[data-log-filter="all"]').click();await settled();assert.ok(await gap()<=2);
        });
        await check('Переключение времени и восстановление хроник показывают последнюю запись',async()=>{
            await logs.evaluate(()=>{game.years=150000;game.birthYear=149984;toggleLogTimeMode();});
            await settled();assert.ok(await gap()<=2);
            await logs.evaluate(()=>_restoreLogEntries(Array.from({length:50},(_,i)=>({text:('Сохранённая хроника. ').repeat(12)+i,
                type:'danger',worldYear:150000,charAge:16}))));await settled();assert.ok(await gap()<=2);
        });
        assert.deepEqual(errors,[],'Нет ошибок страницы');console.log(`PASS ${passed} current runtime UI scenarios`);
    }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
