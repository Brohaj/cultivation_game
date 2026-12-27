const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Реальные действия текущего index.html: UI не подменяет игровую логику.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch({headless:true});
    try {
        const page = await browser.newPage({viewport:{width:1500,height:1100}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.join(PROJECT_ROOT,'index.html')).href);
        let passed = 0;
        async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
        async function fresh() {
            await page.evaluate(() => {
                game.reset(); game.stop();
                document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
                game.selectSpiritualRoot('common'); game.learnTechnique('basic_breathing');
                game.realmIndex=7; game.subLevel=2; game.years=100; game.birthYear=0;
                game.strength=game.spirit=game.luck=1000; game.stones=20000;
                game.qi=0; game.daoEssence=10000; game.artifactDust=10000;
                game.worldEvent=null; Math.random=()=>0;
                game.joinSect('jade_purity'); game.daoLevel=1; game.daoProgress=0;
                game.prestige.daoLevels.jade_purity=1;
                switchTab('cultivation'); updateUI();
            });
        }
        async function clickAcrossRefresh(locator, refresh='updateUI') {
            await locator.scrollIntoViewIfNeeded();
            await locator.evaluate(el => window.pressedActionControl=el);
            const box=await locator.boundingBox(); assert.ok(box);
            await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down();
            await page.evaluate(name => {window[name](); window[name]();},refresh);
            assert.equal(await page.evaluate(() => pressedActionControl.isConnected),true,
                'Фоновое обновление сохраняет нажатый контрол');
            await page.mouse.up(); await page.evaluate(() => new Promise(resolve => setTimeout(resolve,0)));
        }
        const row = () => page.locator('.pill-row').first();
        const action = code => page.locator(`button[onclick="${code}"]`);

        await check('До прорыва берёт только выбранный вид и пересчитывает количество при нажатии',async () => {
            await fresh();
            await page.evaluate(() => {
                game.pills=3; game.refinedPills=12; game.spiritualPills=20; game.heavenlyPills=5;
                game.qi=game.qiNeeded()-15500; updateUI();
            });
            const use = page.locator('#pill-table .btn-pill');
            assert.equal(await page.locator('#v2-pill-amount').inputValue(), 'breakthrough');
            assert.deepEqual(await use.allInnerTexts(), ['Принять ×3','Принять ×4','Принять ×1','Принять ×1']);
            await clickAcrossRefresh(use.first(),'updateTickUI');
            assert.deepEqual(await page.evaluate(()=>[game.pills,game.refinedPills,game.qiNeeded()-game.qi]),[0,12,14000]);
            assert.equal(await use.nth(1).innerText(),'Принять ×3');
            await page.evaluate(()=>{game.addQi(4000);updateTickUI();});
            assert.equal(await use.nth(1).innerText(),'Принять ×2');
            const box = await use.nth(1).boundingBox();
            await page.mouse.move(box.x+8,box.y+8);
            await page.mouse.down();
            await page.evaluate(()=>{game.addQi(5000);updateTickUI();});
            await page.mouse.up();
            await page.waitForFunction(()=>game.qi===game.qiNeeded() && !document.querySelector('#pill-table .btn-pill:enabled'));
            assert.deepEqual(await page.evaluate(()=>[game.refinedPills,game.spiritualPills,game.heavenlyPills]),[11,20,5]);
            assert.equal(await page.locator('#pill-table .btn-pill:enabled').count(),0);
            await page.locator('#v2-pill-amount').selectOption('1');
            assert.ok(await use.nth(2).isEnabled());
            assert.ok(await use.nth(3).isEnabled());
        });
        await check('Количество приёма и очистки меняется независимо',async () => {
            await fresh();
            await page.evaluate(() => {game.pills=110; game.refinedPills=0; updateUI();});
            await page.locator('#v2-pill-amount').selectOption('10');
            assert.equal(await page.locator('#v2-refine-amount').inputValue(),'1');
            await page.locator('#v2-refine-amount').selectOption('10');
            assert.equal(await row().locator('.pill-count').innerText(),'110 шт.');
            const before=await page.evaluate(() => ({gain:game.getPillQi(1),dust:game.artifactDust,
                count:game.getRefineCount(),cost:game.getRefineCost(1)}));
            await clickAcrossRefresh(row().getByRole('button',{name:'Принять',exact:true}),'updateTickUI');
            assert.deepEqual(await page.evaluate(() => ({pills:game.pills,qi:game.qi})),{pills:100,qi:10*before.gain});
            assert.equal(await row().locator('.pill-count').innerText(),'100 шт.');
            await clickAcrossRefresh(row().getByRole('button',{name:'Очистить',exact:true}));
            assert.deepEqual(await page.evaluate(() => ({pills:game.pills,refined:game.refinedPills,dust:game.artifactDust})),
                {pills:100-10*before.count,refined:10,dust:before.dust-10*before.cost});
            assert.deepEqual(await page.locator('#pill-table .pill-count').allInnerTexts(),
                [`${100-10*before.count} шт.`, '10 шт.']);
            assert.equal(await page.locator('#v2-pill-amount').inputValue(),'10');
            await page.evaluate(() => {game.qi=game.qiNeeded()-1; updateUI();});
            const remaining=await page.evaluate(() => game.pills);
            await clickAcrossRefresh(row().getByRole('button',{name:'Принять',exact:true}),'updateTickUI');
            assert.equal(await page.evaluate(() => game.pills),remaining-1,'Пакет останавливается после заполнения ци');
            assert.equal(await row().getByRole('button',{name:'Принять',exact:true}).isDisabled(),true);
        });

        await check('Запас пилюль виден рядом с действиями на ПК и телефоне, в том числе после последней пилюли',async () => {
            await fresh();
            await page.locator('#v2-pill-amount').selectOption('1');
            await page.evaluate(() => { game.pills=1; updateUI(); });
            const stock=page.getByRole('group',{name:'Пилюля ци'}).locator('.pill-count');
            await clickAcrossRefresh(row().getByRole('button',{name:'Принять',exact:true}));
            assert.equal(await stock.isVisible(),true);
            assert.equal(await stock.innerText(),'0 шт.');
            assert.equal(await row().locator('button:enabled').count(),0);
            await page.evaluate(() => {
                game.pills=123456; game.refinedPills=12; game.spiritualPills=4; game.heavenlyPills=1;
                game.prestige.lastBody='alchemist_heir'; game.prestige.bodyAscensions.alchemist_heir=3;
                game._autoRefineEnabled=false;
                updateTickUI();
            });
            await page.locator('#v2-pill-amount').selectOption('100');
            assert.deepEqual(await page.locator('#pill-table .pill-count').allInnerTexts(),
                ['123456 шт.', '12 шт.', '4 шт.', '1 шт.']);
            assert.equal(await row().getByRole('button',{name:'Принять',exact:true}).isEnabled(),true);
            const viewport=page.viewportSize();
            for (const width of [1150,390]) {
                await page.setViewportSize({width,height:720});
                assert.equal(await stock.isVisible(),true);
                assert.ok(await page.locator('#v2-supplies').evaluate(panel => {
                    const title=panel.querySelector('h3').getBoundingClientRect();
                    const batch=panel.querySelector('label').getBoundingClientRect();
                    return panel.scrollWidth<=panel.clientWidth && (batch.top>=title.bottom || batch.left>=title.right)
                        && [...panel.querySelectorAll('.pill-count')].every(el=>el.clientWidth>=el.scrollWidth);
                }),`Запас и выбор количества помещаются при ширине ${width}`);
            }
            const autoRefine=page.getByRole('button',{name:/Автоочистка/});
            assert.equal(await autoRefine.getAttribute('aria-pressed'),'false');
            await clickAcrossRefresh(autoRefine,'updateTickUI');
            assert.equal(await autoRefine.getAttribute('aria-pressed'),'true');
            await page.setViewportSize(viewport);
        });

        await check('Выбор формации бесплатен; улучшение оплачивается один раз и меняет её уровень',async () => {
            await fresh(); await page.evaluate(() => {game.daoLevel=5; updateUI();});
            const stones=await page.evaluate(() => game.stones);
            await clickAcrossRefresh(page.locator('[data-formation-select="qiPillar"]'));
            assert.equal(await page.evaluate(() => game.stones),stones);
            assert.deepEqual(await page.evaluate(() => game.selectedFormations),['qiPillar']);
            assert.equal(await page.locator('[data-formation-select="qiPillar"]').count(),0,'Выбранное не предлагается повторно');
            const cost=await page.evaluate(() => game.getFormationUpgradeCost('qiPillar'));
            await clickAcrossRefresh(page.locator('button[data-formation="qiPillar"]'));
            assert.equal(await page.evaluate(() => game.formations.qiPillar),1);
            assert.equal(await page.evaluate(() => game.stones),stones-cost);
            assert.match(await page.locator('[data-formation-card="qiPillar"] .v2-formation-level').innerText(),/Уровень 1/);
        });

        await check('Ручное поручение платит одну награду, списывает цену и уходит на кулдаун',async () => {
            await fresh();
            const before=await page.evaluate(() => {
                const t=SECT_MISSION_TEMPLATES.gather_stones;
                const m={...t.generate(game,{missionCostMult:1,missionRewardMult:1}),templateId:t.id,text:t.text,cooldown:0};
                game.sectMissions=[m]; switchTab('sect'); updateUI();
                return {stones:game.stones-(m.cost?.stones||0)+(m.reward.stones||0),
                    contribution:game.sect.contribution+game.getSectMissionContribution(m.reward.contribution||0),
                    count:(game.flags.sectMissionsCompleted||0)+1,cooldown:game.getSectMissionCooldown()};
            });
            await clickAcrossRefresh(action('completeSectMissionUI(0)'));
            assert.deepEqual(await page.evaluate(() => ({stones:game.stones,contribution:game.sect.contribution,
                count:game.flags.sectMissionsCompleted,cooldown:game.sectMissions[0].cooldown})),before);
            assert.equal(await action('completeSectMissionUI(0)').isDisabled(),true);
            const after=await page.evaluate(() => ({stones:game.stones,contribution:game.sect.contribution}));
            await action('completeSectMissionUI(0)').press('Enter');
            assert.deepEqual(await page.evaluate(() => ({stones:game.stones,contribution:game.sect.contribution})),after);
            await page.waitForTimeout(1300);
        });

        await check('Поход фиксирует ци, Дао и срок при отправлении; reload и новые бонусы не меняют выдачу',async () => {
            await fresh(); await page.evaluate(() => switchTab('expeditions'));
            const preview=await page.evaluate(() => game.getExpeditionCultivationReward(LOCATIONS.find(l=>l.id==='immortal_palace')));
            const card=page.locator('.expedition-card[data-location="immortal_palace"]');
            const text=await card.innerText();
            assert.ok(text.includes(await page.evaluate(qi=>Math.floor(qi).toLocaleString('ru-RU'),preview.qi)));
            assert.match(text,/Опыт Дао/);
            await clickAcrossRefresh(card.getByRole('button',{name:'Отправиться'}));
            assert.equal(await page.evaluate(() => game.stones),19900);
            const snapshot=await page.evaluate(() => game.expedition);
            assert.deepEqual(snapshot.cultivationReward,preview);
            await page.evaluate(() => saveGame()); await page.reload();
            assert.deepEqual(await page.evaluate(() => game.expedition),snapshot);
            const actual=await page.evaluate(() => {
                Math.random=()=>0; game.spirit*=2; game.selectedFormations=['realmGate']; game.formations.realmGate=10;
                game.worldEvent={...WORLD_EVENTS.find(e=>e.id==='secret_realm'),startYear:game.years};
                const saved=JSON.parse(JSON.stringify(game.expedition)), duration=game.getAdjustedExpeditionDuration();
                const daoExpected=Math.min(saved.cultivationReward.daoMin,game.getDaoProgressRoom());
                const daoBefore={level:game.daoLevel,xp:game.daoProgress};
                game.years+=duration; game.tickExpedition();
                let earnedDao=game.daoProgress-daoBefore.xp;
                for(let level=daoBefore.level;level<game.daoLevel;level++)earnedDao+=game.daoNeeded(level);
                const paid={qi:game.qi,daoLevel:game.daoLevel,dao:game.daoProgress,stones:game.stones,dust:game.artifactDust};
                game.tickExpedition(); switchTab('expeditions'); updateUI();
                return {saved,duration,daoExpected,earnedDao,paid,again:{qi:game.qi,daoLevel:game.daoLevel,dao:game.daoProgress,
                    stones:game.stones,dust:game.artifactDust},expedition:game.expedition};
            });
            assert.deepEqual(actual.saved,snapshot); assert.equal(actual.duration,preview.duration);
            assert.equal(actual.paid.qi,preview.qi); assert.ok(Math.abs(actual.earnedDao-actual.daoExpected)<1e-9);
            assert.deepEqual(actual.again,actual.paid); assert.equal(actual.expedition,null);
            assert.match(await page.locator('.expedition-last-items').innerText(),/ци/);
        });

        await check('Поход и приключение занимают героя по очереди. Слухи видны всё время', async () => {
            await fresh();
            await page.evaluate(() => {
                game.realmIndex=5;
                game.addAdventureRumor('lost_caravan');
                game.expeditionCompletions.spirit_forest=10;
                game.syncEarnedDepths();
                game.startExpedition('spirit_forest');
                switchTab('adventures'); updateUI();
            });
            assert.equal(await page.locator('.adventure-rumor').count(),2);
            assert.match(await page.locator('#adventures-list .adventure-busy').innerText(),/после возвращения/);
            assert.equal(await page.locator('button[onclick^="acceptAdventureUI"]').count(),0);
            await page.evaluate(() => {
                game.years+=game.getAdjustedExpeditionDuration(); game.tickExpedition(); updateUI();
            });
            await clickAcrossRefresh(action("acceptAdventureUI('lost_caravan')"));
            await page.evaluate(() => switchTab('expeditions'));
            const back = page.locator('#expeditions-list').getByRole('button',{name:/Вернуться к приключению/});
            assert.ok(await back.isVisible());
            assert.equal(await page.locator('button[onclick^="startExpeditionUI"]').count(),0);
            assert.equal(await page.locator('#expedition-badge').isVisible(),false);
            await clickAcrossRefresh(back);
            assert.ok(await page.locator('#adventure-card-lost_caravan').isVisible());
            await page.evaluate(() => {game.abandonAdventure(0); switchTab('expeditions'); updateUI();});
            assert.ok(await action("startExpeditionUI('spirit_forest')").isEnabled());
        });

        await check('Финал вознесения показывает 20 лет и сохраняет отложенную награду до срока',async () => {
            await fresh();
            await page.evaluate(() => {
                game.expeditionCompletions.heavenly_auction=10;
                game.addAdventureRumor('ascend_heavenly_auction'); switchTab('adventures'); updateUI();
            });
            await clickAcrossRefresh(action("acceptAdventureUI('ascend_heavenly_auction')"));
            await clickAcrossRefresh(action('chooseAdventureUI(0, 0)'));
            assert.match(await action('chooseAdventureUI(0, 0)').innerText(),/20 лет/);
            await clickAcrossRefresh(action('chooseAdventureUI(0, 0)'));
            const pending=await page.evaluate(() => ({journey:game.activeAdventures[0],pills:game.pills,dust:game.artifactDust}));
            assert.equal(pending.journey.stepDuration,20); assert.equal(pending.journey._finalStep,true);
            assert.ok(pending.journey._pendingRewards); assert.equal(await page.evaluate(() => game.ascendedLocations.heavenly_auction||0),0);
            await page.evaluate(() => saveGame()); await page.reload();
            assert.deepEqual(await page.evaluate(() => game.activeAdventures[0]._pendingRewards),pending.journey._pendingRewards);
            await page.evaluate(() => {Math.random=()=>0; game.years+=19; game.tickAdventures();});
            assert.equal(await page.evaluate(() => game.ascendedLocations.heavenly_auction||0),0);
            assert.equal(await page.evaluate(() => game.artifactDust),pending.dust);
            const result=await page.evaluate(() => {
                game.years++; game.tickAdventures(); const paid={dust:game.artifactDust,pills:game.pills,artifacts:game.artifacts.length};
                game.tickAdventures(); return {paid,again:{dust:game.artifactDust,pills:game.pills,artifacts:game.artifacts.length},
                    tier:game.ascendedLocations.heavenly_auction,active:game.activeAdventures.length};
            });
            assert.equal(result.tier,1); assert.equal(result.active,0); assert.ok(result.paid.dust>pending.dust);
            assert.ok(result.paid.pills>pending.pills); assert.equal(result.paid.artifacts,1); assert.deepEqual(result.again,result.paid);
        });

        await check('Заточка показывает недостающие материалы при наведении, фокусе и касании',async () => {
            await fresh();
            function setupForge() {
                game.stop();
                document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
                const art=game.generateArtifact('common','weapon');
                art.enhance=2; game.artifacts=[art];
                const cost=game.getEnhanceCost(art);
                game.daoEssence=cost.essence-5; game.artifactDust=cost.dust-3; game.stones=cost.croneStones-21;
                switchTab('artifacts'); updateUI();
            }
            await page.evaluate(setupForge);
            const forge=page.locator('.enhance-buttons'), normal=forge.locator('.btn-enhance');
            const protectedButton=forge.locator('.btn-crone'), tip=page.getByRole('tooltip');
            assert.ok(await normal.isDisabled());
            await normal.hover();
            assert.equal(await tip.innerText(),'Не хватает 5 эссенции и 3 пыли.');
            const box=await forge.boundingBox(), popup=await tip.boundingBox();
            assert.ok(popup.y>=box.y+box.height || popup.y+popup.height<=box.y,'Подсказка не закрывает кнопки');
            await protectedButton.hover();
            const allMissing='Не хватает 5 эссенции, 3 пыли и 21 камня.';
            assert.equal(await tip.innerText(),allMissing);
            await page.evaluate(()=>{ game.daoEssence+=5; game.artifactDust+=3; updateTickUI(); });
            assert.equal(await tip.innerText(),'Не хватает 21 камня.');
            assert.ok(await normal.isEnabled());
            assert.ok(await protectedButton.isDisabled());
            await page.mouse.move(1,1);
            await normal.focus();
            await page.keyboard.press('Tab');
            assert.equal(await tip.innerText(),'Не хватает 21 камня.');
            await page.keyboard.press('Escape');
            assert.equal(await tip.count(),0);
            await page.evaluate(()=>{ game.stones+=21; updateTickUI(); });
            assert.ok(await protectedButton.isEnabled());
            await normal.hover();
            assert.equal(await tip.count(),0);

            const mobile=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
            mobile.on('pageerror', error => errors.push(error.message));
            await mobile.goto(page.url());
            await mobile.evaluate(setupForge);
            await mobile.locator('#v2-crone-action').tap();
            assert.equal(await mobile.getByRole('tooltip').innerText(),allMissing);
            assert.equal(await mobile.evaluate(()=>game.artifacts[0].enhance),2);
            await mobile.close();
        });

        await check('Заточка через настоящую кнопку платит материалы один раз и сразу показывает результат',async () => {
            await fresh();
            const cost=await page.evaluate(() => {
                const a=game.generateArtifact('common','weapon'); a.id='current_enhance'; game.artifacts=[a];
                switchTab('artifacts'); updateUI(); return game.getEnhanceCost(a);
            });
            await clickAcrossRefresh(page.locator('#art-card-current_enhance'));
            await clickAcrossRefresh(page.locator('.artifact-forge-panel .btn-enhance'));
            assert.deepEqual(await page.evaluate(() => ({level:game.artifacts[0].enhance,essence:game.daoEssence,dust:game.artifactDust})),
                {level:1,essence:10000-cost.essence,dust:10000-cost.dust});
            assert.match(await page.locator('.artifact-forge-panel').innerText(),/\+1/);
            await page.waitForTimeout(1500);
        });

        await check('Защита эликсиром доступна без камней, при провале списывает ровно одну дозу',async () => {
            await fresh();
            await page.evaluate(() => {
                const item = game.generateArtifact('rare','accessory');
                item.id='moon_guard'; item.enhance=9; game.artifacts=[item];
                game.receiveMoonBatches([{id:'guard',count:2}]);
                game.stones=0; game.daoEssence=game.artifactDust=350;
                Math.random=()=>.9999;
                switchTab('artifacts'); updateUI();
            });
            await clickAcrossRefresh(page.locator('#art-card-moon_guard'));
            assert.ok(await page.locator('#v2-crone-button').isDisabled());
            const guard = page.locator('#v2-guard-button');
            assert.ok(await guard.isEnabled());
            await clickAcrossRefresh(guard);
            assert.deepEqual(await page.evaluate(() => [game.getMoonSupply('guard'),game.stones,game.artifactDust,
                game.daoEssence,game.artifacts[0].enhance,game.enhanceFailstacks]),[1,0,0,0,9,1]);
            await page.waitForTimeout(500);
            assert.ok(await guard.isDisabled());
        });

        await check('Слияние показывает и списывает скидку кузнеца, уничтожая только выбранную жертву',async () => {
            await fresh();
            const costs=await page.evaluate(() => {
                game.prestige.lastBody='ancient_smith'; game.prestige.bodyAscensions.ancient_smith=3;
                const keep=game.generateArtifact('common','weapon'); keep.id='current_keep'; keep.enhance=10;
                const victim=game.generateArtifact('common','weapon'); victim.id='current_victim'; victim.enhance=10;
                game.artifacts=[keep,victim]; game.equippedArtifacts.weapon=victim;
                const discount=game.getActiveBodyPerks().fusionDiscount;
                game.daoEssence=Math.ceil(TRANSCEND_COST[0].essence*(1-discount));
                game.artifactDust=Math.ceil(TRANSCEND_COST[0].dust*(1-discount));
                switchTab('artifacts'); updateUI(); return {essence:game.daoEssence,dust:game.artifactDust,discount};
            });
            assert.equal(costs.discount,.4);
            await clickAcrossRefresh(page.locator('#art-card-current_keep'));
            assert.ok(await page.locator('.artifact-forge-panel .btn-fuse').isDisabled());
            assert.match(await page.locator('.fusion-cost').innerText(),/Экстракт Слияния/);
            await page.evaluate(() => {game.receiveMoonBatches([{id:'extract',count:1}]); renderArtifacts();});
            const price=await page.locator('.fusion-cost').innerText();
            assert.ok(price.includes(`${costs.essence} эссенции`)); assert.ok(price.includes(`${costs.dust} пыли`));
            assert.match(await page.locator('.fusion-victim').innerText(),/сейчас надет/);
            await clickAcrossRefresh(page.locator('.artifact-forge-panel .btn-fuse'));
            assert.equal(await page.evaluate(() => game.getMoonSupply('extract')),0);
            assert.deepEqual(await page.evaluate(() => ({ids:game.artifacts.map(a=>a.id),level:game.artifacts[0].transcend,
                enhance:game.artifacts[0].enhance,essence:game.daoEssence,dust:game.artifactDust,equipped:game.equippedArtifacts.weapon})),
                {ids:['current_keep'],level:1,enhance:10,essence:0,dust:0,equipped:null});
        });

        await check('Пилюлю можно приберечь на следующее вознесение этой же техники',async () => {
            await fresh();
            await page.evaluate(() => {
                const id='basic_breathing';
                game.receiveMoonBatches([{id:'ascend',techId:id,count:1}]);
                game.techLevels[id]=TECHNIQUES.find(t=>t.id===id).maxLevel;
                game.daoEssence=80;
                switchTab('techniques'); renderTechniques(); updateUI();
            });
            const card=page.locator('#tech-card-basic_breathing');
            const without=card.locator('.btn-ascend:not(.btn-ascend-pill)');
            const withPill=card.locator('.btn-ascend-pill');
            assert.match(await withPill.innerText(),/0 эссенции/);
            await clickAcrossRefresh(without);
            assert.deepEqual(await page.evaluate(() => [game.getMoonSupply('ascend'),game.daoEssence]),[1,30]);
            await page.waitForTimeout(2100);
            await page.evaluate(() => {
                game.techLevels.basic_breathing=TECHNIQUES.find(t=>t.id==='basic_breathing').maxLevel;
                renderTechniques(); updateUI();
            });
            assert.ok(await without.isDisabled());
            assert.match(await withPill.innerText(),/30 эссенции/);
            await clickAcrossRefresh(withPill);
            assert.deepEqual(await page.evaluate(() => [game.getMoonSupply('ascend'),game.daoEssence,
                TECHNIQUES.find(t=>t.id==='basic_breathing').tier]),[0,0,'rare']);
        });

        await check('Обучение выдаёт XP сразу; активация и повышение качества закрываются после жизни',async () => {
            await fresh(); await page.evaluate(() => switchTab('techniques'));
            const card=page.locator('#tech-card-basic_breathing');
            await clickAcrossRefresh(card.locator('.btn-unequip'));
            assert.equal(await page.evaluate(() => game.isTechEquipped('basic_breathing')),false);
            await clickAcrossRefresh(card.locator('.btn-equip'));
            assert.equal(await page.evaluate(() => game.isTechEquipped('basic_breathing')),true);
            const bulk=await page.evaluate(() => game.getInsightPurchaseInfo(10));
            await clickAcrossRefresh(page.locator('#btn-insight-multi10'));
            assert.equal(await page.evaluate(() => game.daoEssence),10000-bulk.cost);
            assert.equal(await page.evaluate(() => game._insightUses),bulk.count);
            assert.equal(await page.evaluate(() => game._pendingInsightXP||null),null);
            assert.ok(await page.evaluate(() => game.techXP.basic_breathing>0||game.techLevels.basic_breathing>1));
            const info=await page.evaluate(() => {
                const t=TECHNIQUES.find(t=>t.id==='basic_breathing'); game.techLevels[t.id]=t.maxLevel; game.techXP[t.id]=0;
                renderTechniques(); return game.getTechAscendInfo(t.id);
            });
            const before=await page.evaluate(() => game.daoEssence);
            await clickAcrossRefresh(card.locator('.btn-ascend'));
            assert.equal(await page.evaluate(() => game.daoEssence),before-info.essence);
            assert.equal(await page.evaluate(() => TECHNIQUES.find(t=>t.id==='basic_breathing').tier),info.to);
            assert.equal(await page.evaluate(() => game.techLevels.basic_breathing),1);
            assert.equal(await page.evaluate(() => game.techXP.basic_breathing),0);
            await page.waitForTimeout(2100);
            await page.evaluate(() => {game.beginRebirth(false); renderTechniques(); updateUI();});
            assert.equal(await page.locator('#techniques-list .btn-equip:enabled,#techniques-list .btn-unequip:enabled,#techniques-list .btn-ascend:enabled').count(),0);
            assert.equal(await page.locator('#btn-insight').isDisabled(),true);
        });
        assert.deepEqual(errors,[],'Нет ошибок страницы');
        console.log(`${passed} current action scenarios passed, 0 page errors`);
    } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
